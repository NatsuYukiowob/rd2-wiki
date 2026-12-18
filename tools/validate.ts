import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseTree, COORD_TOLERANCE } from './lib/svg-parse.js';
import { MAX_LABEL_LENGTH, MAX_TEXT_LENGTH, checkNodeTextRecord, mergeNodes, type NodeTextMap, type RawNode } from './lib/node-text.js';
import { readLocales, type LocaleData } from './lib/locales.js';
import { parseCost } from '../src/lib/cost.js';
import { mythicCoreByKind } from '../src/lib/currency.js';
import { growthIssue, maxLevelValue, parseGrowth, round2 } from '../src/lib/growth.js';
import { extractKeywords } from '../src/lib/keywords.js';
import { checkChangelog, isCalendarDate } from '../src/lib/changelog.js';
import { groupOfColor } from '../src/lib/glossary-groups.js';
import { branchOfId, categoryOfZh, elementOfStroke, typeOfZh } from '../src/lib/taxonomy.js';
import { buildAdjacency, detectCycle, findRoots, prerequisiteChain, unreachableFrom } from '../src/lib/graph.js';
import { readPngSize } from './lib/png.js';
import { riftIconGroup } from './lib/icon-group.js';
import { isGlossaryAlias } from '../src/lib/types.js';
import { BATTLE_TEXT_FIELDS, RELIC_TEXT_FIELDS } from '../src/lib/tactics.js';
import { expandTier, levelTableFor } from '../src/lib/upgrade-tiers.js';
import { deriveParams, parseNumber, type StatParams } from '../src/lib/dice-calc.js';
import { SP_STEP } from '../src/lib/dice-stats.js';
import { BRANCH_ZH } from '../src/lib/labels.js';
import { OFFGAME_TARGETS, ROW_TARGETS } from '../src/lib/offgame.js';
import { EVENT_ICON_KINDS } from '../src/lib/events.js';
import { RELIC_GOODS, relicUnit } from '../src/lib/relic.js';
import { RELIC_DICT, unitLabel } from '../src/lib/relic-i18n.js';
import { REWARD_CURRENCY_KEY, TIER_ALT_FIELD, allRewardGrants, rewardTextSlots, type RewardTextSlot } from '../src/lib/rewards-i18n.js';
import type { Lang } from '../src/lib/i18n.js';
import type { DiceStat, Edge, GlossaryRecord, Growth, RewardCatalog, UnlockVia, UpgradeCostTable, UpgradeTier } from '../src/lib/types.js';

/**
 * 資料樹的預期根節點（各分支的第一個骰子）。
 * 若真實資料的根集合與此不同，代表結構被改壞或有節點斷線，必須人工確認再更新此常數。
 */
const EXPECTED_ROOTS = ['1001', '2001', '3001', '4008', '5002'];

/**
 * 畫布尺寸。改這個數字＝改整張圖的座標系，`src/scripts/tree-canvas.ts` 的縮放推算、
 * `tests/e2e` 的幾何斷言、以及 CLAUDE.md 記的那組不變量都跟著它——所以它是常數不是變數。
 * 遊戲改版真的需要換畫布時，是連同上面那些一起改，不是讓 CI 默默放行。
 */
const EXPECTED_VIEWBOX: [number, number, number, number] = [0, 0, 2000, 1700];

/**
 * 兩顆節點中心至少要離這麼遠。
 *
 * 規則 5 是用「離這個座標最近、容差 0.5 以內」的節點來決定邊接到誰的。兩顆節點疊在一起時，
 * 同一個端點會同時對上兩顆，`find()` 取到哪一顆只看它們在 SVG 裡的先後順序——把重複的那顆
 * 往上挪一行，整條前置鏈就換人了，而 diff 只有兩行位置對調。實測正本最近的一對相距 40。
 */
const MIN_NODE_DISTANCE = 5;

/**
 * 遊戲資料表的管理 ID，**格式綁死節點型別**：骰子 `D000`、骰子技能 `D0000`、共通節點 `S0200`。
 *
 * 不寫成一個寬鬆的 `/^[DS]\d{3,4}$/`：那樣把符文的 `D0000` 改成 `D123`、或把玩家被動的
 * `S0201` 改成 `D0201`，只要不撞號就照樣過關——而 `gameId` 刻意不進 tree.json，
 * 這條規則是它唯一的防線，寬鬆等於沒有。（實測全部節點都符合這組對應。）
 */
const GAME_ID_BY_TYPE: Record<string, RegExp> = {
  '骰子': /^D\d{3}$/,
  '骰子符文': /^D\d{4}$/,
  '玩家被動': /^S\d{4}$/,
  '支援': /^S\d{4}$/,
};

/**
 * 圖示來源檔的最低解析度（最長邊）。`data/icons/` 與 `data/board-icons/` 共用同一個下限，
 * 因為兩邊的入口都是 `addIcon()`（`tools/add-icon.ts`），那支工具擋的就是這個數字——
 * 工具擋得比閘門鬆或緊，都會變成「加得進來、CI 卻不收」或反過來。
 */
const MIN_ICON_LONGEST_EDGE = 96;

/** `checkHashNamedIconDir()` 的結果。錯誤與警告由呼叫端自己併進 errors／warnings。 */
interface HashNamedIconDirScan {
  /** 目錄裡實際存在的 `.png` 檔名（去掉副檔名）＝可被引用的雜湊集合。 */
  hashes: Set<string>;
  /** 雜湊 → PNG 尺寸。**不是有效 PNG 的不會進來**，呼叫端用「查不到」代表「(c) 已經報過了」。 */
  sizes: Map<string, { width: number; height: number }>;
  errors: string[];
  warnings: string[];
}

/**
 * 掃一個「檔名＝內容 sha256 前 12 碼」的圖示目錄：檔名與內容相符、是有效且夠大的 PNG、
 * 沒有孤兒檔、沒有站台根本不會用到的雜檔。
 *
 * 規則 7（`data/icons/`）與規則 21（`data/board-icons/`）掃的是同一種目錄，2026-08-23 以前
 * 是兩份相隔 200 行的複製實作——而且**已經漂移**：規則 21 那份不驗 PNG 結構與解析度（放一張
 * 用 sha256 命名的純文字檔進去，validate 一個字都不說，直到 `npm run build` 由 sharp 噴出
 * 一句不含任何節點 id 的 `unsupported image format`）、逐 entry 讀檔算雜湊（同一張圖被 k 個
 * id 共用就噴 k 條一模一樣的錯、同一個檔案讀 k 次）、孤兒檔的嚴重度還跟規則 7 相反。
 * 所以這裡只留一份，兩邊的差別只剩呼叫端傳進來的規則編號與解析度下限。
 *
 * 子規則編號在兩條規則之間**刻意對齊**：(b) 檔名≠內容雜湊、(c) PNG 結構與解析度、
 * (d) 孤兒檔（只警告）。同一件事在兩條規則裡是同一個字母。
 *
 * ⚠️ **目錄讀不到時回傳一條錯誤，不拋例外。** 驗證器是 CI 的閘門，任何一個檔案系統入口
 * 拋出去都會把前面累積的錯誤一起丟掉，CLI 印出來的會是 stack trace 而不是「❌ N 個問題」
 * （實測：`mv data/board-icons` 之後 `npm run validate` 噴原始 ENOENT，其餘規則一條都沒跑）。
 *
 * @param referenced 「有人引用到」的雜湊集合；不在裡面的檔案就是孤兒檔。
 */
function checkHashNamedIconDir(
  dir: string,
  referenced: ReadonlySet<string>,
  opts: { rule: string; minLongestEdge: number },
): HashNamedIconDirScan {
  const scan: HashNamedIconDirScan = { hashes: new Set(), sizes: new Map(), errors: [], warnings: [] };
  let fileNames: string[];
  try {
    fileNames = readdirSync(dir);
  } catch (e) {
    scan.errors.push(`${opts.rule}: 讀不到圖示目錄 ${dir}（${(e as Error).message}）`);
    return scan;
  }
  for (const fileName of fileNames) {
    const filePath = join(dir, fileName);
    // 只掃小寫 `.png` 會讓 `abc.PNG`／`old.webp`／`.DS_Store` 在下面每一條檢查裡完全隱形：
    // 把一個雜湊對不上的檔案改名成 `.PNG` 就直接繞過 (b) 的比對，而站台端只認小寫 `.png`
    // ——那個檔案是死的。所以不當作不存在，至少警告一條。
    if (!fileName.endsWith('.png')) {
      scan.warnings.push(`${opts.rule}: ${filePath} 不是小寫 .png 檔，站台不會使用它（檔名一律是內容 sha256 前 12 碼 ＋ .png）`);
      continue;
    }
    const expectedHash = fileName.slice(0, -'.png'.length);
    scan.hashes.add(expectedHash);
    const buf = readFileSync(filePath);
    // (b): 檔案內容的 sha256 前 12 碼必須等於檔名，防止「改了內容卻沒改檔名」造成快取污染。
    const actualHash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    if (actualHash !== expectedHash) scan.errors.push(`${opts.rule}(b): 圖示 ${filePath} 的內容 sha256 前 12 碼為 ${actualHash}，與檔名不符`);
    // (c): 必須是有效 PNG，且最長邊 ≥ 下限。
    const size = readPngSize(buf);
    if (!size) {
      scan.errors.push(`${opts.rule}(c): 圖示 ${filePath} 不是有效的 PNG`);
    } else if (Math.max(size.width, size.height) < opts.minLongestEdge) {
      scan.errors.push(`${opts.rule}(c): 圖示 ${filePath} 最長邊 ${Math.max(size.width, size.height)}px，小於最低要求 ${opts.minLongestEdge}px`);
    } else {
      scan.sizes.set(expectedHash, size);
    }
    // (d): 沒有人引用的圖示，只警告不擋 PR——那只是 repo 裡多一個沒人用的 PNG，而擋下來
    // 會連「換圖忘了刪舊檔」這種無害的 PR 一起擋掉。
    if (!referenced.has(expectedHash)) scan.warnings.push(`${opts.rule}(d): 圖示 ${filePath} 未被任何節點引用`);
  }
  return scan;
}
/**
 * 掃一份「一筆一個 id、每筆自帶一張圖示雜湊」的資料檔——`data/tactics.json` 與
 * `data/boss.json` 共用（規則 24 與規則 25）。
 *
 * 這兩份是**第三、第四條資產路徑**：正本管線（規則 7）只處理 SVG 引用到的圖示，`/board`
 * 的純骰子圖（規則 21）另立一條，而戰術與 Boss 根本不是骰子樹的節點——它們不花錢解鎖、
 * 沒有前置、不進成本計算，所以連 `nodes.json` 那一側都沒有。少了這條規則，「漏一欄」
 * 「圖檔不存在」「兩條戰術指到同一張圖」「id 撞號」「`#標記` 打錯字」全部會安靜地通過 CI。
 *
 * ⚠️ **`data/board-icons.json` 是 `{id: hash}` 的對應表，這兩份不是**：戰術與 Boss 的資料
 * 本來就是我們自己的，沒有「要對到 SVG 裡的節點 id」這個約束，所以雜湊直接寫進紀錄的
 * `icon` 欄，一筆一個地方改，不必兩個檔案一起維護。
 *
 * 子規則編號跟規則 7／21 **刻意對齊**：(b) 檔名≠內容雜湊、(c) PNG 結構與解析度、
 * (d) 孤兒檔（只警告）——那三條由 `checkHashNamedIconDir()` 產生，同一件事在四條規則裡是
 * 同一個字母。這裡自己產的是 (a) 最外層形狀、(e) 每筆的欄位、(f) 指向的圖不存在、
 * (g) 兩筆共用同一張圖、(h) id 格式與撞號、(k) `#標記` 不在白名單。
 *
 * 回傳 `records` 給呼叫端做各自的語意檢查（規則 24 的階段／模式），**只含通過 (e) 的那些**
 * ——把結構壞掉的也交出去，呼叫端每一條語意檢查都得再判一次 `typeof`，而那正是漂移的起點。
 */
function checkIconedRecordList(
  raw: unknown,
  opts: {
    rule: string;
    file: string;
    iconsDir: string;
    idPattern: RegExp;
    /** 每一筆允許出現的欄位（含選填）；不在裡面的就是未知欄位。 */
    knownKeys: readonly string[];
    /** 每一筆都必須是非空字串的欄位。 */
    requiredText: readonly string[];
    /**
     * 選填、但**只要出現就必須是非空字串**的欄位。
     *
     * ⚠️ 這不是潔癖，是 2026-08-26 code review 抓到的真漏洞：`coop` 原本只擋空字串，
     * 寫成 `null`／`123`／`["x"]` 全部零錯誤通過——而頁面端 `t.coop ? '1' : undefined`
     * 對 `null` 是 falsy，那條戰術在合作模式下**整條消失**，正是 (j) 號稱要擋的失敗。
     * 同 `unlock-exceptions.json` 需要規則 18 驗 `unlockPaid` 型別的理由。
     */
    optionalText?: readonly string[];
    /** 要掃 `#關鍵字` 標記的欄位（選填欄位缺席時跳過）。 */
    markupKeys: readonly string[];
    /** `data/keywords.json` 的全部鍵，同規則 8 的白名單。 */
    whitelist: string[];
    /**
     * 放寬 (g)「兩筆不准指向同一張圖」的分組：兩筆**同組時**才准共用同一張圖，同組也**必須**共用。
     *
     * 只有 `data/rift-shop.json` 用（`riftIconGroup`，`gameId` 去掉 Low／Mid／High）：客戶端只給
     * `*Low` 畫圖，同一個效果的三個檔位在遊戲裡本來就是同一張圖，39 張 ↔ 61 筆是正確狀態而不是漏加圖。
     * `label` 只用在錯誤訊息。
     *
     * ⚠️ **不做成 `boolean`。** 整條關掉的話，(g) 真正要擋的「複製上一筆、忘了換成新加進來
     * 的那張」就完全沒人守了——而那時 (d)(f) 全部沉默（檔案在、也沒有孤兒檔），畫面上是
     * 兩條長得一模一樣的卡片。綁在欄位上才留得住這個保護：同名共用是設計，跨名共用是抄錯。
     */
    sharedIconKey?: { label: string; of: (rec: Record<string, unknown>) => string | undefined };
    /** 已確認官方共用 Sprite 的 ID 群；其他跨 ID 重複仍擋下。 */
    sharedIconIds?: readonly (readonly string[])[];
  },
): { records: Record<string, unknown>[]; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const push = (m: string) => errors.push(m);

  // (a) 最外層。跟規則 21 驗 board-icons.json 的最外層同一個理由：整份被寫成物件或字串時，
  // 底下每一條檢查都會拿到空集合而「安靜地全過」。
  if (!Array.isArray(raw)) {
    push(`${opts.rule}(a): ${opts.file} 的最外層必須是陣列`);
    return { records: [], errors, warnings };
  }
  if (raw.length === 0) {
    push(`${opts.rule}(a): ${opts.file} 是空陣列`);
    return { records: [], errors, warnings };
  }

  // (e) 每一筆的結構與欄位型別。這份檔案是社群 PR 直接改的，而頁面讀它時只有一個 `as`
  // ＝執行期零檢查（規則 18／21(e)／23 都是為了同一個理由才存在）。
  const known = new Set(opts.knownKeys);
  const records: Record<string, unknown>[] = [];
  for (let i = 0; i < raw.length; i++) {
    const rec = raw[i];
    // 訊息一律指得出「第幾筆」——這份檔案沒有鍵，只說「某一筆壞了」等於要人自己數。
    const at = `${opts.file} 第 ${i + 1} 筆`;
    if (!isPlainObject(rec)) { push(`${opts.rule}(e): ${at}必須是物件`); continue; }
    const label = typeof rec.id === 'string' && rec.id.length > 0 ? `${at}（id ${rec.id}）` : at;
    let ok = true;
    for (const key of opts.requiredText) {
      if (typeof rec[key] !== 'string' || (rec[key] as string).length === 0) {
        push(`${opts.rule}(e): ${label} 的 ${key} 必須是非空字串`);
        ok = false;
      } else if ((rec[key] as string).length > MAX_TEXT_LENGTH) {
        push(`${opts.rule}(e): ${label} 的 ${key} 超過 ${MAX_TEXT_LENGTH} 字`);
        ok = false;
      }
    }
    for (const key of opts.optionalText ?? []) {
      if (rec[key] === undefined) continue;
      if (typeof rec[key] !== 'string' || (rec[key] as string).length === 0) {
        push(`${opts.rule}(e): ${label} 的 ${key} 若存在就必須是非空字串（不用時整個欄位省略），目前是 ${JSON.stringify(rec[key])}`);
        ok = false;
      } else if ((rec[key] as string).length > MAX_TEXT_LENGTH) {
        push(`${opts.rule}(e): ${label} 的 ${key} 超過 ${MAX_TEXT_LENGTH} 字`);
        ok = false;
      }
    }
    for (const key of Object.keys(rec)) {
      // 未知欄位是錯不是潔癖：把 `coop` 打成 `co-op` 時，(e) 的必填檢查完全沉默
      // （它是選填的），畫面上「這條戰術合作模式沒有另一種效果」跟真的沒有一模一樣。
      if (!known.has(key)) { push(`${opts.rule}(e): ${label} 有未知欄位 ${JSON.stringify(key)}`); ok = false; }
    }
    // icon 的值必須是 12 碼小寫 hex。少了這條，值會被原封不動拿去組路徑（規則 21(e) 的
    // 實測：`{"icon": {"hash":"x"}}` 讓路徑變成 `[object Object].webp`）。
    if (typeof rec.icon !== 'string' || !/^[0-9a-f]{12}$/.test(rec.icon)) {
      push(`${opts.rule}(e): ${label} 的 icon ${JSON.stringify(rec.icon)} 不是 12 碼小寫 hex 的圖示雜湊`);
      ok = false;
    }
    if (ok) records.push(rec);
  }

  // (h) id 的格式與撞號。撞號時後面每一條檢查看起來都正常（兩筆都在、圖都在），
  // 畫面上是同一個編號出現兩次。
  const seen = new Map<string, number>();
  for (let i = 0; i < records.length; i++) {
    const id = records[i]!.id as string;
    if (!opts.idPattern.test(id)) push(`${opts.rule}(h): ${opts.file} 的 id ${JSON.stringify(id)} 不符 ${opts.idPattern.source}`);
    const first = seen.get(id);
    if (first !== undefined) push(`${opts.rule}(h): ${opts.file} 的 id ${id} 重複（第 ${first + 1} 筆與第 ${i + 1} 筆）`);
    else seen.set(id, i);
  }

  // (b)(c)(d) 目錄本身，與規則 7／21 共用（見 checkHashNamedIconDir 的說明）。
  const scan = checkHashNamedIconDir(opts.iconsDir, new Set(records.map(r => r.icon as string)), {
    rule: opts.rule,
    minLongestEdge: MIN_ICON_LONGEST_EDGE,
  });
  scan.errors.forEach(push);
  scan.warnings.forEach(m => warnings.push(m));

  // (f) 每一筆指向的圖都要真的在目錄裡。訊息印**實際讀取的路徑**而不是寫死的常數
  // ——測試會把圖複製到暫存目錄再驗，寫死等於指著一個好端端在那裡的檔案說它不存在
  // （規則 21(f) 記過同一件事，而且當時測試還一邊傳 tmpDir 一邊斷言寫死路徑）。
  for (const rec of records) {
    const hash = rec.icon as string;
    if (!scan.hashes.has(hash)) push(`${opts.rule}(f): ${opts.file} 的 ${rec.id} 指向的圖 ${join(opts.iconsDir, `${hash}.png`)} 不存在`);
  }

  // (g) 兩筆不准指向同一張圖。最常見的成因是「複製上一筆、忘了換成新加進來的那張」，
  // 而那時 (d)(f) 全部沉默：檔案存在、目錄裡也沒有多出來的孤兒檔（新圖從頭到尾沒被加
  // 進去過），畫面上就是兩條長得一模一樣的卡片。
  const idsByHash = new Map<string, string[]>();
  for (const rec of records) {
    const hash = rec.icon as string;
    idsByHash.set(hash, [...(idsByHash.get(hash) ?? []), rec.id as string]);
  }
  for (const [hash, ids] of idsByHash) {
    if (ids.length <= 1) continue;
    if (opts.sharedIconIds?.some(group => ids.every(id => group.includes(id)))) continue;
    if (opts.sharedIconKey === undefined) {
      push(`${opts.rule}(g): ${opts.file} 的 ${ids.join('、')} 指向同一張圖 ${hash}.png`);
      continue;
    }
    // 有 sharedIconKey 時只擋「不同組卻共用同一張圖」。⚠️ 比的是**值**不是筆數：
    // 同組三筆共用一張是設計，兩個不同組撞到同一張仍然是抄錯。
    const groups = [...new Set(records.filter(r => r.icon === hash).map(r => String(opts.sharedIconKey!.of(r))))];
    if (groups.length > 1) {
      push(`${opts.rule}(g): ${opts.file} 的 ${ids.join('、')} 指向同一張圖 ${hash}.png，但它們的${opts.sharedIconKey.label}不同（${groups.join('、')}）——同一張圖只給同一組的多個檔位共用`);
    }
  }

  // (g) 的**反方向**：同一個 sharedIconKey 的多筆也必須共用同一張圖。
  //
  // ⚠️ 少了這一半，`sharedIconKey` 就只是個單向的放行條款，而放行條款自己成了漏洞
  // （2026-09-06 code review 抓到，已實測重現：**零錯誤零警告**）。失敗長相是
  // `npm run add-icon -- --rift-shop 73 new.png`——`addRecordIcon()` 只更新被指名的那一筆，
  // 同名的 72／74 仍指著舊雜湊。這時每一條既有檢查都沉默：
  // (d) 舊圖還被兄弟引用著、不是孤兒；(f) 兩張圖都真的在目錄裡；(g) 新雜湊只有一筆、
  // 舊雜湊那兩筆同名。畫面上是**同一個效果的三個檔位出現兩種圖**，而 CI 全綠。
  if (opts.sharedIconKey !== undefined) {
    const hashesByKey = new Map<string, Map<string, string[]>>();
    for (const rec of records) {
      const key = opts.sharedIconKey.of(rec);
      if (key === undefined) continue; // 沒填 gameId 由 (e) 負責
      const byHash = hashesByKey.get(key) ?? new Map<string, string[]>();
      byHash.set(rec.icon as string, [...(byHash.get(rec.icon as string) ?? []), rec.id as string]);
      hashesByKey.set(key, byHash);
    }
    for (const [key, byHash] of hashesByKey) {
      if (byHash.size <= 1) continue;
      const detail = [...byHash].map(([hash, ids]) => `${ids.join('／')}→${hash}.png`).join('、');
      push(`${opts.rule}(g): ${opts.file} 裡${opts.sharedIconKey.label}同為「${key}」的幾筆指向不同的圖（${detail}）——同一組的每個檔位必須共用同一張圖，換圖時要整組一起換`);
    }
  }

  // (h) 的第二半：`gameId` 也不准撞號。
  //
  // ⚠️ 這不是把 (h) 的 id 檢查抄一份——兩個欄位擋的是不同的失敗（2026-09-06 code review）。
  // `id` 撞號畫面上看得出來（同一個編號出現兩次）；`gameId` 撞號**畫面上完全正常**，
  // 它是拿本站對上游資料表的 join key，而 `requiredText` 只驗它是非空字串。
  // 具體情境：複製兄弟列來新增一個檔位——`id` 換了、`grade` 換了、`name` 與 `icon` 照抄
  // （前兩者滿足 (h)(j)，後兩者在舊的同名分組下被放行），**只有 `gameId` 忘了改**。
  // CI 全綠，下次拿新版客戶端表對帳時兩筆會 join 到上游同一列。
  // 節點那邊由規則 16 守著同一件事，戰術／Boss／裂縫效果在這條之前一個都沒有。
  const seenGameId = new Map<string, string>();
  for (const rec of records) {
    const gameId = rec.gameId;
    if (typeof gameId !== 'string' || gameId.length === 0) continue; // 型別由 (e) 負責
    const first = seenGameId.get(gameId);
    if (first !== undefined) {
      push(`${opts.rule}(h): ${opts.file} 的 ${first} 與 ${rec.id as string} 的 gameId 都是 ${JSON.stringify(gameId)}——那是對上游資料表的 join key，撞號在畫面上看不出來`);
    } else seenGameId.set(gameId, rec.id as string);
  }

  // (k) 效果文字裡的 `#標記` 必須落在 data/keywords.json 的白名單內——跟規則 8 對節點文案
  // 做的是同一件事。⚠️ 這條不是可有可無的：`renderStaticText()` 對比不到白名單的標記會
  // 原樣吐出一個裸的 `#`，而那在畫面上跟「上游漏填的佔位符」長得一模一樣（Boss 蛇王的
  // `召喚#一般怪物` 就一度被當成佔位符）。
  for (const rec of records) {
    for (const key of opts.markupKeys) {
      const text = rec[key];
      if (typeof text !== 'string') continue;
      try { extractKeywords(text, opts.whitelist); }
      catch (e) { push(`${opts.rule}(k): ${opts.file} 的 ${rec.id} 的 ${key} ${(e as Error).message}`); }
    }
  }

  return { records, errors, warnings };
}

/** `checkDiceIconMap()` 的結果。錯誤與警告由呼叫端自己併進 errors／warnings。 */
interface DiceIconMapResult {
  errors: string[];
  warnings: string[];
}

/**
 * 掃一條「一顆骰子一張圖、對應表是 `{節點 id: hash}`」的資產路徑。規則 21
 * （`/board` 的純骰子圖）與規則 30（`/dice` 的 3D 骰子圖）共用這一支。
 *
 * 這是跟 data/icons/ 平行的一類資產路徑——正本管線（規則 7）只處理 SVG 引用到的圖示，
 * 這些圖完全不在正本裡，換掉節點圖示的那條規則對它們視而不見。少了這條規則，「漏了一顆
 * 骰子沒配圖」「配到的檔案不存在」「檔名被手動改過跟內容對不上」「放進去的根本不是 PNG
 * 或小到會糊」「留著沒人引用的孤兒檔」「兩顆骰子指到同一張圖」「對應表裡留著早就不是骰子
 * 的 id」全部會安靜地通過 CI，直到有人真的打開那一頁才看得到破圖、缺圖或兩顆一樣的骰子。
 *
 * 子規則：(a) 骰子漏一筆對應／(b)(c)(d) 目錄本身，與規則 7 共用 checkHashNamedIconDir()
 * 且字母刻意對齊（檔名≠內容雜湊／PNG 結構與解析度／孤兒檔只警告）／(e) 對應表的值格式／
 * (f) 指向的圖不存在／(g) 兩筆指向同一張圖／(h) 對應表自己的孤兒 entry。
 *
 * ⚠️ **不要為第二條路徑複製第二份出去**（同 `checkHashNamedIconDir()` 的說明）：上一份
 * 複製品漂到「不驗 PNG、孤兒檔嚴重度相反、逐 entry 重複讀檔」才被抓到。
 */
function checkDiceIconMap(opts: {
  /** 規則編號，例如 `規則 21`。所有訊息都以它開頭。 */
  rule: string;
  /** 對應表的檔名，只用在訊息裡（測試會把資料放暫存目錄，寫死路徑等於指著別的檔說話）。 */
  mapName: string;
  /** 對應表的內容；`null` 代表沒有提供這份資料（該規則只警告）。 */
  map: unknown;
  /** 說明這條路徑是做什麼的，接在「沒有提供 X，」後面。 */
  purpose: string;
  /** 圖示目錄。驗證器會實際讀取此目錄下的檔案內容做 sha256 比對，並列出孤兒檔案。 */
  iconsDir: string;
  /** 畫面上這些圖的稱呼，用在 (g) 的訊息裡（「兩顆骰子指到同一張純骰子圖」）。 */
  iconLabel: string;
  /** 哪些 id 是骰子（(a) 與 (h) 共用同一個定義）。 */
  diceIds: Set<string>;
  /** 規則 19 的地盤：文案側與幾何側各自有哪些 id。 */
  textIds: Set<string>;
  geomIds: Set<string>;
  /** 規則 1 的地盤：結構壞掉的 id。 */
  structurallyBad: Set<string>;
  minLongestEdge: number;
}): DiceIconMapResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  // ⚠️ 訊息**不加前綴**：呼叫端的 `push` 也沒有加，`checkHashNamedIconDir()` 回來的那幾條
  // 更是原樣轉送。加了的話同一條規則會有兩種長相，而測試多半用 regex 比對、看不出來
  // （2026-09-21 就是這樣讓 (f) 的 `toContain` 紅掉才發現的）。
  const push = (m: string) => errors.push(m);
  const warn = (m: string) => warnings.push(m);

  const { rule, mapName, map } = opts;
  if (map === null) {
    warn(`${rule}: 沒有提供 ${mapName}，${opts.purpose}未檢查`);
    return { errors, warnings };
  }
  if (typeof map !== 'object' || Array.isArray(map)) {
    // 跟規則 1 驗 nodes.json 的最外層同一個理由：整份被寫成陣列或字串時，底下每一條檢查都會
    // 拿到空集合而「安靜地全過」。
    push(`${rule}: ${mapName} 的最外層必須是以節點 id 為鍵的物件`);
    return { errors, warnings };
  }

  const entries = Object.entries(map as Record<string, unknown>);

  // (e) 值必須是 12 碼小寫 hex，也就是「一個圖示雜湊」。這份檔案跟 unlock-exceptions.json
  // 一樣是社群 PR 直接改的，而 `build-data.ts` 讀它時只有一個 `as`＝執行期零檢查（規則 18
  // 就是為了同一個理由才存在）。少了這條，值會被原封不動拿去組路徑：`{"1001": {"hash":"x"}}`
  // 變成 `[object Object].png`，`{"1001": "../../data/nodes"}` 讓閘門去讀圖示目錄
  // 外面的檔案（兩者實測都成立）。先過濾一次，後面每條檢查才拿得到乾淨的輸入。
  const iconOf = new Map<string, string>();
  for (const [id, hash] of entries) {
    if (typeof hash === 'string' && /^[0-9a-f]{12}$/.test(hash)) iconOf.set(id, hash);
    else push(`${rule}(e): ${mapName} 的 ${id} 對應到 ${JSON.stringify(hash)}，不是 12 碼小寫 hex 的圖示雜湊`);
  }

  // (a) 每一顆骰子節點都要在對應表裡有一筆。
  const entryIds = new Set(entries.map(([id]) => id));
  for (const id of opts.diceIds) {
    if (!entryIds.has(id)) push(`${rule}(a): 骰子 ${id} 在 ${mapName} 沒有對應的圖`);
  }

  // (b)(c)(d) 目錄本身：檔名＝內容雜湊、是有效且夠大的 PNG、沒有孤兒檔或非 .png 雜檔。
  // 以目錄實際檔案為準掃一次，而不是逐 entry 讀檔算雜湊——同一張圖被 k 個 id 共用時，
  // 後者會把同一個檔案讀 k 次、噴 k 條一模一樣的錯（規則 7 的註解早就寫了這件事）。
  const scan = checkHashNamedIconDir(opts.iconsDir, new Set(iconOf.values()), {
    rule,
    minLongestEdge: opts.minLongestEdge,
  });
  scan.errors.forEach(m => errors.push(m));
  scan.warnings.forEach(warn);

  // (f) 每一筆指向的圖都要真的在目錄裡。
  //
  // 訊息印的是**實際讀取的路徑**（`opts.iconsDir`），不是寫死的目錄名：測試會把圖示複製到
  // 暫存目錄再驗，寫死等於指著一個檔案好端端在那裡的路徑說它不存在（規則 10 的對應訊息印的
  // 也是真正的 centerPath）。稱呼也不寫「骰子 ${id}」——對應表裡的 id 不保證還是骰子，
  // 那是 (h) 的事。
  for (const [id, hash] of iconOf) {
    const filePath = join(opts.iconsDir, `${hash}.png`);
    if (!scan.hashes.has(hash)) push(`${rule}(f): ${mapName} 的 ${id} 指向的圖 ${filePath} 不存在`);
  }

  // (g) 兩筆不准指向同一張圖。最常見的成因是「複製上一筆、忘了換成新加進來的那張」，
  // 而那時 (a)(d)(f) 全部沉默：每顆骰子都有對應、檔案存在、目錄裡也沒有多出來的孤兒檔
  // （新圖從頭到尾沒被加進去過），畫面上就是兩顆長得一模一樣的骰子。
  const idsByHash = new Map<string, string[]>();
  for (const [id, hash] of iconOf) idsByHash.set(hash, [...(idsByHash.get(hash) ?? []), id]);
  for (const [hash, ids] of idsByHash) {
    if (ids.length > 1) push(`${rule}(g): 節點 ${ids.join('、')} 指向同一張${opts.iconLabel} ${hash}.png，每顆骰子要有自己的圖`);
  }

  // (h) 反方向：對應表自己不准有孤兒 entry。
  //
  // (a) 從骰子出發問「有沒有一筆」、(d) 從目錄出發問「有沒有被引用」，兩條都沒有人從
  // Object.keys(map) 出發問「這個 id 還在嗎、還是骰子嗎」。少了 (h)，「某顆骰子從
  // 正本移除，nodes.json 與 SVG 都改了、對應表忘了刪那筆」是零錯誤的——只要
  // 那筆指向的是一張仍被別人引用的既有圖，(d) 與 (f) 都不會說話（2026-08-23 review F21-1
  // 實測：塞一筆 "9999" 指向既有雜湊，validate 完全通過）。規則 19 抓得到 SVG↔nodes 的
  // 殘餘，這條規則得自己抓自己的。
  //
  // ⚠️ 這裡要先跳過不屬於這條規則的 id：`withText` 濾掉的那些各自有規則 19 與規則 1 在
  // 說話，照樣報下去的話，`nodes.json` 漏一筆文案就會多出一條指向對應表的假錯誤
  // （實測：刪掉 1001 的文案 → 多一條「1001 不是骰子節點」）。只留下「兩邊都在、結構
  // 也合法，但它就不是骰子」與「兩邊都找不到」。
  for (const id of entryIds) {
    if (opts.diceIds.has(id)) continue;
    if (opts.textIds.has(id) !== opts.geomIds.has(id)) continue; // 規則 19 的地盤
    if (opts.structurallyBad.has(id)) continue; // 規則 1 的地盤
    push(`${rule}(h): ${mapName} 的 ${id} 不是（或已不是）骰子節點，這筆對應是孤兒`);
  }

  return { errors, warnings };
}

export interface ValidateOpts {
  /**
   * `data/keywords.json` 的內容。key ＝不含 `#` 的詞（規則 8 的白名單），值是玩家看得到的解釋。
   * 兩個角色刻意共用一份檔案：分開放的話，白名單加了詞卻忘了寫解釋，兩邊都不會有人報錯。
   */
  keywords: Record<string, GlossaryRecord>;
  /**
   * `data/nodes.json` 的內容：以節點 id 為鍵的全部文案（2026-08-22 起正本 SVG 只剩幾何）。
   *
   * 型別刻意用 `unknown` 而不是 `NodeTextMap`：這份檔案是社群 PR 直接改的，validate 的職責
   * 之一就是驗它的結構（規則 1）。宣告成已驗過的型別，等於在型別層面假設「它一定合法」，
   * 而規則 1 要擋的正是不合法的那些。
   */
  nodeText: unknown;
  /**
   * `data/upgrade-cost.json`；沒有這份資料時傳 `null`（規則 15 只警告）。
   *
   * 刻意做成必填而不是可選：可選的話，哪天有人重構掉這個參數，規則 15 會安靜地不再執行，
   * 而所有測試照樣全綠。要跳過就得自己寫一個 `null` 出來，那是看得見的決定。
   * 型別刻意用 `unknown`（同 `nodeText`）：規則 15 要先驗形狀，宣告成已驗過的型別等於假設它一定合法。
   */
  upgradeCostTable: unknown;
  /**
   * `data/maxlevel-official.json`；沒有這份資料時傳 `null`（規則 17 只警告）。型別用 `unknown`，理由同上。
   *
   * 跟 `upgradeCostTable` 一樣刻意必填：規則 17 是描述文字被解析錯時唯一會說話的東西，
   * 讓它變成可選就等於讓它可以被安靜地關掉。⚠️ CLI 讀這份檔案時**不走「不存在＝null」那條路**：
   * 它不進建置，`build:data` 不讀它，檔案被刪的話除了這條規則沒有任何地方會發現。
   */
  maxLevelOfficial: unknown;
  /**
   * `data/unlock-exceptions.json`；沒有這份資料時傳 `null`。
   *
   * 一樣刻意必填。這個檔案在 2026-08-21 之前只有 2 筆、沒有任何顯示用途，所以沒人守它；
   * 現在它有 9 筆而且 `note` 會直接印在面板上，規則 18 就是它唯一的防線（見那條的說明）。
   */
  unlockExceptions: Record<string, { unlockVia: string; note?: unknown; unlockPaid?: unknown; bypassPrereq?: unknown }> | null;
  /**
   * `data/changelog.json`；沒有這份資料時傳 `null`。
   *
   * 跟其他資料檔一樣刻意必填。更新日誌是全站唯一**沒有自動來源**的內容，而「忘了寫」
   * 在畫面上跟「這次沒更新」長得一模一樣——規則 20 是它唯一的防線，可選就等於可以被
   * 安靜地關掉。
   */
  changelog: unknown;
  /** 圖示所在目錄；驗證器會實際讀取此目錄下的檔案內容做 sha256／PNG 結構檢查，並列出孤兒圖示。 */
  iconsDir: string;
  /**
   * 資料正本所在目錄，用來解析 SVG 裡的相對圖檔路徑（目前只有中央樞紐的 `tree-center.png`）。
   * 刻意跟 iconsDir 分開、也刻意不預設成 `dirname(iconsDir)`：測試會把圖示複製到暫存目錄再驗，
   * 那時 iconsDir 的上層根本不是資料目錄，靠推導只會去錯的地方找檔案然後報一個假的錯。
   */
  dataDir: string;
  /**
   * `data/board-icons.json`；沒有這份資料時傳 `null`。
   *
   * `/board` 骰盤編輯器用的是「純骰子圖」（不含底板），跟正本 SVG 引用的節點圖示是兩條
   * 平行的資產路徑——正本管線只處理 SVG 引用到的圖示，這批圖完全不在正本裡，所以沒有任何
   * 既有規則守得到它。跟其他資料檔一樣刻意必填：可選就等於可以被安靜地關掉。
   *
   * 型別刻意用 `unknown` 而不是 `Record<string, string>`（跟 `nodeText` 同一個理由）：
   * 這份檔案是社群 PR 直接改的，`build-data.ts` 讀它時也只有一個 `as`＝執行期零檢查。
   * 宣告成已驗過的型別，等於在型別層面假設「它一定合法」，而規則 21(e) 要擋的正是不合法的
   * 那些——`{"1001": {"hash":"x"}}` 在改成 `unknown` 之前會被直接 `join()` 成
   * `[object Object].png`，`{"1001": "../../data/nodes"}` 更是讓閘門去讀目錄外的檔案。
   */
  boardIcons: unknown;
  /**
   * `data/board-icons/` 所在目錄；規則 21 讀取此目錄下的檔案內容做 sha256 比對，並列出孤兒檔案。
   * 跟 iconsDir 一樣刻意分開傳入（不推導自 dataDir）：測試會把圖示複製到暫存目錄再驗。
   */
  boardIconsDir: string;
  /**
   * `data/dice3-icons.json`；沒有這份資料時傳 `null`。
   *
   * `/dice` 圖鑑的卡片用的是遊戲的 3D 立體骰子圖（3 號素材），跟 `/board` 的扁平卡片視角
   * （2 號）與正本 SVG 引用的節點圖示（有底板）是三條互不重疊的資產路徑——同一顆骰子在三處
   * 的圖不一樣，沒有任何既有規則守得到這一條。跟其他資料檔一樣刻意必填：可選就等於可以被
   * 安靜地關掉。型別用 `unknown` 的理由同 `boardIcons`。
   */
  dice3Icons: unknown;
  /** `data/dice3-icons/` 所在目錄；規則 30 讀取此目錄下的檔案內容做 sha256 比對，並列出孤兒檔案。 */
  dice3IconsDir: string;
  /**
   * `data/passive-upgrade-cost.json`；沒有這份資料時傳 `null`。
   *
   * 型別刻意用 `unknown`（同 `boardIcons`／`nodeText`）：這份檔案是社群 PR 直接改的，
   * `/sim` 讀它時也只有一個 `as`。宣告成已驗過的型別，等於在型別層面假設它一定合法。
   *
   * 跟其他資料檔一樣刻意必填。這份資料**不進 `tree.json`**（tier 是
   * `(maxLevel, unlockCost.gold)` 的純函數），代價是「表與節點對不上」在產物層面完全沒有
   * 痕跡：一顆節點對不到 tier，`/sim` 只會安靜地不讓它升級——跟「這顆本來就不能升級」在
   * 畫面上一模一樣。規則 22 是它唯一的防線。
   */
  passiveUpgradeCost: unknown;
  /**
   * `data/dice-stats.json`：每顆骰子的基本能力值與強化數據（官方資料表的兩個分頁併成一份）。
   *
   * 型別刻意用 `unknown`（同 `boardIcons`／`passiveUpgradeCost`）：這份檔案是社群 PR 直接改的，
   * 宣告成已驗過的型別等於在型別層面假設它一定合法，而規則 23 要擋的正是不合法的那些。
   * 沒有這份資料時傳 `null`，規則 23 只警告——`/dice` 的數值區跟著整塊不顯示，站台照常運作。
   */
  diceStats: unknown;

  /**
   * `data/tactics.json` 的內容。型別刻意用 `unknown`（同 `boardIcons`／`diceStats`）：
   * 這份是社群 PR 直接改的，宣告成已驗過的型別等於在型別層面假設它一定合法，
   * 而規則 24 要擋的正是不合法的那些。沒有這份資料時傳 `null`，規則 24 只警告
   * ——`/tactic` 那一頁跟著整頁不建，站台其餘部分照常運作。
   */
  tactics: unknown;
  /** `data/tactic-icons/` 所在目錄；規則 24 讀此目錄比對雜湊並列出孤兒檔。 */
  tacticIconsDir: string;
  /** `data/boss.json` 的內容。同 `tactics`，沒有時傳 `null`。 */
  boss: unknown;
  /** `data/boss-icons/` 所在目錄。 */
  bossIconsDir: string;
  /**
   * `data/prereq-ranks.json`：「某個祖先要先練到某等級」才解得開的條件（客戶端
   * `DiceTreeNodeTable` 的 `NeedNode`／`NeedNodeRank`）。沒有這份資料時傳 `null`，規則 26 只警告。
   *
   * 型別刻意用 `unknown`（同 `boardIcons`／`passiveUpgradeCost`／`diceStats`）：這份是維護者
   * 手抄的、沒有自動來源的資料，而 `build-data.ts` 讀它時只有一個 `as` ＝執行期零檢查。
   * 宣告成已驗過的型別等於在型別層面假設它一定合法，而規則 26 要擋的正是不合法的那些。
   */
  prereqRanks: unknown;
  /** `data/rift-shop.json` 的內容。同 `tactics`，沒有時傳 `null`（規則 27 只警告）。 */
  riftShop: unknown;
  /** `data/rift-shop-icons/` 所在目錄。⚠️ 這一份是 39 張圖對 61 筆，見規則 27 的說明。 */
  riftShopIconsDir: string;
  /** `data/relics.json` 的內容。同 `tactics`，沒有時傳 `null`（規則 32 只警告）。 */
  relics: unknown;
  /** `data/relic-icons/` 所在目錄。 */
  relicIconsDir: string;
  /** `data/relic-levels.json` 的內容；`relics` 是 `null` 時不看。 */
  relicLevels: unknown;
  /** `data/relic-crystal.json` 的內容。沒有時傳 `null`（規則 33 只警告）。 */
  relicCrystal: unknown;
  /** `data/seasons.json` 的內容。沒有時傳 `null`（規則 34 只警告）。 */
  seasons: unknown;
  /**
   * `data/rewards.json` 的內容。獎勵本身**沒有 validate 規則**（`tests/data/rewards.test.ts` 守），這裡只給規則 35(h)
   * 對譯文的鍵；沒有時傳 `null`（35(h) 不看）。
   */
  rewards: unknown;
  /**
   * `data/offgame-effects.json`：骰子樹符文／玩家被動對 /board 數值卡片的語意（規則 28）。
   * 型別刻意用 `unknown`（同 `diceStats`／`prereqRanks`）：規則 28 要擋的正是不合法的那些。
   * 沒有這份資料時傳 `null`，規則 28 只警告——/board 的局外加成跟著全部算 0。
   */
  offgameEffects: unknown;
  /**
   * `data/events.json`：期間限定活動（`/events`，規則 29）。沒有這份資料時傳 `null`，
   * 規則 29 只警告——同 `tactics`／`riftShop`，那條路 CLI 走不到，是給單元測試與舊分支用的。
   */
  events: unknown;
  /** `public/events/` 所在目錄：活動的遊戲內截圖（規則 29(j) 驗引用得到、順帶警告孤兒檔）。 */
  eventShotsDir: string;
  /** `data/locales/` 底下各語言的譯文（規則 35，`tools/lib/locales.ts` 的 `readLocales()`）。沒有譯文時傳 `{}`。 */
  locales: LocaleData;
}

export interface ValidateResult {
  /** 會擋下 PR 的問題；空陣列代表通過。 */
  errors: string[];
  /** 不擋 PR，但值得在 PR 摘要中提醒貢獻者／審閱者的事項（待接線節點、佔位符、孤兒圖示）。 */
  warnings: string[];
}

/**
 * CI 資料守門員：對 `data/dice-tree.svg` 做語意驗證。
 *
 * 這是社群 PR 唯一的自動化防線——SVG 的 diff 沒辦法逐行 review，所以每條規則的錯誤訊息
 * 都必須帶上足以定位問題的資訊（節點 id 或邊的座標／d 值），並在可行時保留既有工具
 * （svg-parse／cost／growth／keywords）拋出的引導語（例如「請先執行 npm run normalize」）。
 */
/** `typeOfZh` 的反向查表；只有規則 15 需要（它拿到的是英文型別，正本寫的是中文）。 */
/** 規則 22 與 23 共用：社群改得到的 JSON 拿進來時，第一件事都是問「它是不是一個普通物件」。 */
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * WebP 裡的 EXIF／XMP chunk 名稱（規則 29(j)）。逐 chunk 走 RIFF，不靠 `file` 指令的判讀。
 * 不是 WebP 的檔回空陣列；29(j) 另外規定截圖必須是 `.webp`，所以不會有別的格式漏過這一關。
 */
export function webpMetadataChunks(buf: Uint8Array): string[] {
  const text = (i: number) => String.fromCharCode(...buf.subarray(i, i + 4));
  if (buf.length < 12 || text(0) !== 'RIFF' || text(8) !== 'WEBP') return [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const found: string[] = [];
  for (let i = 12; i + 8 <= buf.length;) {
    const tag = text(i);
    const size = view.getUint32(i + 4, true);
    if (tag === 'EXIF' || tag === 'XMP ') found.push(tag.trim());
    i += 8 + size + (size & 1);
  }
  return found;
}

const ZH_BY_TYPE: Record<string, string> = { dice: '骰子', rune: '骰子符文', passive: '玩家被動', support: '支援' };
const zhOfType = (t: string | undefined) => (t && Object.hasOwn(ZH_BY_TYPE, t) ? ZH_BY_TYPE[t] : undefined);
const typeOfZhSafe = (t: string | undefined) => zhOfType(t) !== undefined;

export function validate(svgText: string, opts: ValidateOpts): ValidateResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const push = (m: string) => errors.push(m);
  const warn = (m: string) => warnings.push(m);

  let parsed;
  try {
    parsed = parseTree(svgText);
  } catch (e) {
    // parseTree 本身已涵蓋「SVG 子集」規則（絕對 transform／絕對邊指令／直屬子元素／
    // 形狀元素／stroke／marker-end），一旦失敗代表資料連結構都不合法，其餘規則無從檢查起。
    return { errors: [`規則 0（SVG 子集）: ${(e as Error).message}`], warnings: [] };
  }
  const { nodes, edges } = parsed;
  const whitelist = Object.keys(opts.keywords);

  // 規則 1（先驗最外層）：整份檔案被寫成陣列或字串時，底下每一條規則都會拿到空集合而
  // 「安靜地全過」。這裡先給它一個有規則編號、看得懂該改哪個檔的錯誤，再往下走。
  let nodeText: Record<string, unknown> = {};
  if (typeof opts.nodeText === 'object' && opts.nodeText !== null && !Array.isArray(opts.nodeText)) {
    nodeText = opts.nodeText as Record<string, unknown>;
  } else {
    push('規則 1: data/nodes.json 的最外層必須是以 id 為鍵的物件');
  }

  // 規則 19: 正本 SVG 的 id 集合 ≡ data/nodes.json 的鍵集合（雙射，兩邊零殘餘）。
  //
  // 文案與幾何拆成兩個檔之後，這是唯一會說「它們已經不同步」的地方。少了這條，SVG 少一個
  // 節點只會讓 JSON 多一筆沒人引用的孤兒（畫面上安靜地少一顆），JSON 少一筆則會讓合併時
  // 丟出一個沒有規則編號、看不出該改哪個檔的例外。兩種殘餘都要**逐一列出 id**——幾百個節點，
  // 只說「數量對不上」等於沒說。
  const textIds = new Set(Object.keys(nodeText));
  const geomIds = new Set(nodes.map(n => n.id));
  const missingText = [...geomIds].filter(id => !textIds.has(id));
  const orphanText = [...textIds].filter(id => !geomIds.has(id));
  if (missingText.length > 0) push(`規則 19: 這些節點在正本 SVG 有幾何、但 data/nodes.json 沒有文案：${missingText.join('、')}`);
  if (orphanText.length > 0) push(`規則 19: data/nodes.json 這些鍵在正本 SVG 找不到對應節點：${orphanText.join('、')}`);

  // 規則 1: data/nodes.json 的結構（欄位齊全、型別、長度、選用欄位不得寫成空字串）。
  //
  // 這條規則以前是「`<title>` 必須與 `data-*` 全等」——`<title>` 是 name ＋ description 的
  // 完整副本（23.5 KB），規則 1 的存在理由就是守那份副本。副本沒了，規則 1 就不再是「比對兩份
  // 文案」，而是「這份唯一的文案結構完不完整」。
  const structurallyBad = new Set<string>();
  for (const [id, rec] of Object.entries(nodeText)) {
    const msgs = checkNodeTextRecord(id, rec, MAX_TEXT_LENGTH);
    if (msgs.length > 0) structurallyBad.add(id);
    for (const m of msgs) push(`規則 1: ${m}`);
  }

  // 只有「兩邊都在、而且結構合法」的節點進得了 `withText`。硬合併壞掉的那幾筆只會再噴一輪
  // 「缺少 name」這種看起來無關、實際上是同一個問題的錯誤，把真正的原因埋掉。
  //
  // ⚠️ **這個過濾集合只給需要文案的規則用**（1／3／4／8／9／14／15／16／17）。幾何規則
  // （2／5／6／7／10／13／18／19）一律走完整的 `nodes`——它們跟文案無關，餵過濾後的集合
  // 等於「`nodes.json` 漏一筆」會被翻譯成幾十條指向 SVG 的假錯誤。實測刪掉 `1001` 一筆
  // 文案（幾何完好無缺）會產生 55 條錯誤，其中 54 條是規則 5／6／10／18 在說「從根不可達」
  // 「邊端點未對齊」——全都指錯檔案，而唯一說對的規則 19 被埋在裡面。而「忘了改另一個檔」
  // 正是兩檔正本之下最容易犯的錯。
  const withText: RawNode[] = mergeNodes(
    nodes.filter(n => textIds.has(n.id) && !structurallyBad.has(n.id)),
    Object.fromEntries(Object.entries(nodeText).filter(([id]) => geomIds.has(id) && !structurallyBad.has(id))) as NodeTextMap,
  );
  const gameIdSeen = new Map<string, string>();

  // 規則 2: id 唯一與編碼規律（首碼＝分支 1-5，次碼＝ 0-6，其後兩碼任意；1.1.0 起遊戲自己的
  // 太陽骰子用 1501、它的符文用 1601，次碼 5／6 是上游新開的層，不是打錯）
  const seen = new Set<string>();
  for (const n of nodes) {
    if (seen.has(n.id)) push(`規則 2: 重複的 id ${n.id}`);
    seen.add(n.id);
    if (!/^[1-5][0-6]\d\d$/.test(n.id)) push(`規則 2: id 不符編碼規律 ${n.id}`);
  }

  for (const n of withText) {
    // 規則 3: type 與 stroke（元素）對應——支援節點的 stroke 必須是 support 色，反之亦然；
    // 其餘節點的 stroke 必須是它自己那個分支（id 首碼）的顏色。站台的顏色看 stroke、分支看 id，
    // 兩者不符時畫面上就是一顆火焰色的自然系節點，而前兩種寫法都放得過它。
    try {
      const t = typeOfZh(n.typeZh);
      const el = elementOfStroke(n.stroke);
      const branch = branchOfId(n.id);
      if ((el === 'support') !== (t === 'support')) push(`規則 3: 節點 ${n.id} 的 stroke 與 type 不對應`);
      else if (el !== 'support' && el !== branch) push(`規則 3: 節點 ${n.id} 的 stroke ${n.stroke} 是 ${el} 分支的顏色，與 id 的分支 ${branch} 不符`);
    } catch (e) { push(`規則 3: 節點 ${n.id} ${(e as Error).message}`); }

    // 規則 4: 成本文法。`cost` 只寫錢，等級上限一律走 `maxLevel` 欄位。
    //
    // 搬家前等級上限有兩個寫法：123 個骰子符文寫在 `data-cost` 的第二行「最高 N 級」，
    // 40 個玩家被動寫在 `<title>` 最後一行「最高等級：N」。同一件事兩個位置，而且兩邊
    // **從不重疊**——所以舊版那條「兩者不一致就報錯」的交叉檢查其實一次都沒觸發過。
    // 現在只有一個位置，`parseCost` 直接拒絕第二行，不讓那個位置長回來。判斷寫在
    // `parseCost` 裡而不是這裡，是為了讓 build-data 與 validate 對同一份輸入給同一個答案。
    try { parseCost(n.costRaw); } catch (e) { push(`規則 4: 節點 ${n.id} 成本 ${(e as Error).message}`); }

    // 規則 8: 關鍵字白名單（# 標記必須能比對到白名單詞）
    try { extractKeywords(n.description, whitelist); } catch (e) { push(`規則 8: 節點 ${n.id} ${(e as Error).message}`); }

    // 規則 14: 骰子覺醒（nodes.json 的 `awakening`）。只有骰子有、而且每顆骰子都要有——
    // 「可有可無」的欄位在這裡是最糟的設計：漏填 40 顆只會讓面板少一段字，validate 全綠、
    // 節點數也沒變。長度上限由規則 1 一併把關（選用欄位也算在 MAX_TEXT_LENGTH 內）。
    if (n.typeZh === '骰子') {
      if (!n.awakening) push(`規則 14: 骰子 ${n.id} 缺少 awakening（每顆骰子都有 7 骰點覺醒效果）`);
      // 覺醒文字跟描述一樣會顯示給玩家、也帶 `#` 標記，同一套白名單規則
      try { extractKeywords(n.awakening, whitelist); } catch (e) { push(`規則 14: 節點 ${n.id} 的覺醒 ${(e as Error).message}`); }
    } else if (n.awakening) {
      push(`規則 14: 節點 ${n.id}（${n.typeZh}）不該有 awakening——覺醒是骰子專屬的`);
    }

    // 規則 16: 管理 ID 與細分類。管理 ID 是這份正本與遊戲資料表唯一對得起來的鍵，
    // 重複或漏填會讓「拿新版資源包來對」這件事失去依據，而站台完全不受影響——正因為
    // 站台不顯示它（不進 tree.json），這條規則是它唯一的防線。
    const gameIdPattern = GAME_ID_BY_TYPE[n.typeZh];
    // 型別本身不合法是規則 3 的事；這裡沒有對應樣式就跳過，不重複報一個看起來像別的問題的錯
    if (gameIdPattern && !gameIdPattern.test(n.gameId)) push(`規則 16: 節點 ${n.id}（${n.typeZh}）的 gameId ${JSON.stringify(n.gameId)} 不符合 ${gameIdPattern.source}`);
    else if (gameIdSeen.has(n.gameId)) push(`規則 16: gameId ${n.gameId} 重複（節點 ${gameIdSeen.get(n.gameId)} 與 ${n.id}）`);
    else gameIdSeen.set(n.gameId, n.id);
    if (n.typeZh === '玩家被動') {
      if (!n.categoryZh) push(`規則 16: 玩家被動 ${n.id} 缺少 category`);
      else { try { categoryOfZh(n.categoryZh); } catch (e) { push(`規則 16: 節點 ${n.id} ${(e as Error).message}`); } }
    } else if (n.categoryZh) {
      push(`規則 16: 節點 ${n.id}（${n.typeZh}）不該有 category——細分類只用在玩家被動上`);
    }

    // 規則 9: 成長值單位一致性；`{n}` 佔位符是上游資料問題，只警告不擋 PR
    try {
      const g = parseGrowth(n.description);
      if (g.dataIssue === 'placeholder') warn(`規則 9: 節點 ${n.id} 的成長值含 {n} 佔位符（上游資料尚未填值），不擋 PR`);
    } catch (e) { push(`規則 9: 節點 ${n.id} ${(e as Error).message}`); }
  }

  // 規則 8(b): 詞彙表自身。每個詞條的三個欄位都要有值，解釋文字裡的 `#` 標記也要查得到——
  // 那些解釋會跟著節點一起顯示給玩家（見 build-data 的傳遞閉包），解釋裡指到一個不存在的詞，
  // 面板上就是一個查不到東西的 `#`，而逐節點的規則 8 永遠掃不到它。
  const codeSeen = new Map<string, string>();
  for (const [term, record] of Object.entries(opts.keywords)) {
    if (term.length === 0 || term.length > MAX_TEXT_LENGTH) push(`規則 8(b): 詞彙 ${JSON.stringify(term)} 的長度不合法`);
    if (term.startsWith('#')) push(`規則 8(b): 詞彙 ${JSON.stringify(term)} 不應包含開頭的 #`);
    if (record && isGlossaryAlias(record)) {
      // 別名只准指向有解釋的本尊，而且只准跳一層——允許鏈狀別名的話，展開時要防環，
      // 而防環的程式碼會比「不准鏈」本身複雜得多，換來的只是一個沒有人需要的自由度。
      const target = opts.keywords[record.aliasOf];
      if (!target) push(`規則 8(b): 詞彙 ${term} 的 aliasOf 指向不存在的詞 ${JSON.stringify(record.aliasOf)}`);
      else if (isGlossaryAlias(target)) push(`規則 8(b): 詞彙 ${term} 的 aliasOf 指向另一個別名 ${record.aliasOf}，不允許鏈狀別名`);
      continue;
    }
    const entry = record;
    if (!entry?.code) push(`規則 8(b): 詞彙 ${term} 缺少 code`);
    else {
      // code 從 2026-08-22 起不只是個標識字串，它就是 /dice 與 /guide/keywords 上那個詞條的
      // **HTML id 與網址錨點**（`/guide/keywords#FROZEN`）。兩件事因此變成硬性要求：
      // 撞號會讓同一頁出現兩個相同的 id（瀏覽器只跳得到第一個，另一個詞從此連不到），
      // 含非 ASCII 或空白則會讓錨點在網址列被編碼成一長串轉義字元。
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(entry.code)) {
        push(`規則 8(b): 詞彙 ${term} 的 code ${JSON.stringify(entry.code)} 不是合法的錨點（須為英文字母開頭的 ASCII 識別字）`);
      }
      const owner = codeSeen.get(entry.code);
      if (owner) push(`規則 8(b): code ${entry.code} 重複（詞彙 ${owner} 與 ${term}）——它是詞條頁的 HTML id，不能撞號`);
      else codeSeen.set(entry.code, term);
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(entry?.color ?? '')) push(`規則 8(b): 詞彙 ${term} 的 color 不是 #RRGGBB：${JSON.stringify(entry?.color)}`);
    // 色碼不只是顏色，它決定這個詞歸在遊戲名詞頁的哪一個分類（src/lib/glossary-groups.ts 的 GROUPS）。
    // 出現沒見過的顏色時，那個詞會從每一頁消失，而所有引用它的 `#關鍵字` 會連到一個不存在的
    // 錨點——兩件事在畫面上都不報錯。buildGlossary() 也會對同一件事丟例外（建置當場失敗），
    // 這裡是資料閘門那一側的同一道防線，讓 `npm run validate` 就先說話。
    else if (!groupOfColor(entry!.color)) push(`規則 8(b): 詞彙 ${term} 的 color ${entry!.color} 不屬於已知的關鍵字分組；請在 src/lib/glossary-groups.ts 的 GROUPS 補上這一組，並決定它歸在 GUIDE_TABS 的哪一個分類`);
    if (!entry?.desc) push(`規則 8(b): 詞彙 ${term} 缺少 desc`);
    else if (entry.desc.length > MAX_TEXT_LENGTH) push(`規則 8(b): 詞彙 ${term} 的 desc 超過 ${MAX_TEXT_LENGTH} 字`);
    try { if (entry?.desc) extractKeywords(entry.desc, whitelist); }
    catch (e) { push(`規則 8(b): 詞彙 ${term} 的解釋 ${(e as Error).message}`); }
  }

  // 規則 15: 技能升級花費表。等級必須是 1..N 連續整數、金額非負，而且——最要緊的——
  // 第 1 級的金幣必須等於它所適用的節點在正本裡寫的解鎖金幣。那是兩份資料唯一的交點：
  // 對不起來就代表其中一份是舊的，而兩邊各自看都完全合法。
  //
  // 形狀先驗再讀：這份 JSON 是社群改得到的，某一列寫成 `null` 或 `levels` 寫成物件時，直接讀
  // `r.level` 會丟例外——前面累積的錯誤跟著一起不見，CLI 只剩一段 stack trace（同
  // `checkHashNamedIconDir()` 那段「驗證器不拋例外」的理由）。
  const rawTable = opts.upgradeCostTable;
  if (rawTable === null) {
    warn('規則 15: 沒有提供 data/upgrade-cost.json，骰子符文的升級花費表未檢查');
  } else if (!isPlainObject(rawTable)) {
    push('規則 15: data/upgrade-cost.json 的最外層必須是物件（含 appliesTo 與 levels 兩個欄位）');
  } else {
    const appliesTo = isPlainObject(rawTable['appliesTo']) ? rawTable['appliesTo'] : {};
    const appliesType = typeof appliesTo['type'] === 'string' ? appliesTo['type'] : undefined;
    const rawLevels = rawTable['levels'] ?? [];
    if (!Array.isArray(rawLevels)) push(`規則 15: data/upgrade-cost.json 的 levels 必須是陣列，實際是 ${JSON.stringify(rawLevels)}`);
    const levels: unknown[] = Array.isArray(rawLevels) ? rawLevels : [];
    if (!typeOfZhSafe(appliesType)) push(`規則 15: appliesTo.type ${JSON.stringify(appliesTo['type'])} 不是合法的節點型別`);
    if (levels.length === 0) push('規則 15: 升級花費表是空的');
    levels.forEach((r, i) => {
      if (!isPlainObject(r)) {
        push(`規則 15: data/upgrade-cost.json 的第 ${i + 1} 列必須是物件，實際是 ${JSON.stringify(r)}`);
        return;
      }
      const { level, gold, core } = r;
      if (level !== i + 1) push(`規則 15: 第 ${i + 1} 列的 level 是 ${level}，等級必須是 1..N 連續`);
      if (!Number.isInteger(gold) || (gold as number) < 0) push(`規則 15: ${level} 級的 gold 不是非負整數：${gold}`);
      if (!Number.isInteger(core) || (core as number) < 0) push(`規則 15: ${level} 級的 core 不是非負整數：${core}`);
    });
    if (appliesTo['maxLevel'] !== levels.length) {
      push(`規則 15: appliesTo.maxLevel（${appliesTo['maxLevel']}）與表格長度（${levels.length}）不一致`);
    }
    const first = isPlainObject(levels[0]) ? levels[0] : {};
    const firstGold = first['gold'];
    const firstCore = first['core'];
    // ⚠️ 出現在 `passive-upgrade-cost.json` 的 `special` 裡的節點要跳過。`special` 的定義就是
    // 「套不進通用表的節點」，而這條規則做的正是「拿通用表的第 1 級去對節點的解鎖成本」——
    // 對一顆官方單獨列表的節點問這件事，答案本來就會不一致，報出來是誤判。`levelTableFor()`
    // 執行期也是 special 優先，兩邊同一個判準。
    // （`special` 不限於玩家被動：4303 已經是骰子符文，而太陽強化（1601，20 級）這種自帶
    //  一張逐級表的骰子符文正是會落在這裡的下一個例子。）
    const rule15Special = new Set(
      isPlainObject((opts.passiveUpgradeCost as { special?: unknown } | null | undefined)?.special)
        ? Object.keys((opts.passiveUpgradeCost as { special: Record<string, unknown> }).special)
        : [],
    );
    for (const n of withText) {
      if (n.typeZh !== zhOfType(appliesType)) continue;
      if (rule15Special.has(n.id)) continue;
      let unlockGold: number | null = null;
      let unlockCore: number | null = null;
      try {
        const pc = parseCost(n.costRaw);
        unlockGold = pc.cost.gold;
        unlockCore = pc.cost.core;
      } catch { continue; }   // 成本格式本身壞掉是規則 4 的事，這裡不重複報
      // 等級上限以前是從 `data-cost` 第二行剖出來的；2026-08-22 起改讀 data/nodes.json 的
      // `maxLevel` 欄位。這一行漏改的話條件永遠不成立、整條規則 15 對所有節點靜默跳過。
      if (n.maxLevel !== appliesTo['maxLevel']) continue;
      if (unlockGold !== firstGold) {
        push(`規則 15: 節點 ${n.id} 的解鎖金幣 ${unlockGold} 與升級花費表 1 級的 ${firstGold} 不一致`);
      }
      // 核心也要對。只驗金幣的話，上游哪天讓符文解鎖也要核心，表格的 1 級仍寫 core: 0、
      // 規則 15 照樣全綠，而面板那句「練滿 N 級累計…含解鎖那一次」會少報核心。
      if (unlockCore !== firstCore) {
        push(`規則 15: 節點 ${n.id} 的解鎖核心 ${unlockCore} 與升級花費表 1 級的 ${firstCore} 不一致`);
      }
    }
  }

  // 規則 17: 官方滿級數值反向驗算。
  //
  // `growth` 是用正則從一段中文描述裡挖出來的，而挖錯不會有任何一條既有規則說話：
  // 少寫一個 `(+4%)` 只會讓 growth 變成 null（面板那行「1 級 X → 50 級 Y」整條不見）、
  // 多一個負號會算出「50 級 −10.3 秒」、括號寫成全形則整段配不到。三種都是合法的 SVG、
  // 合法的成本、合法的關鍵字，規則 1–16 全部放行。
  //
  // 這條規則拿官方資料表自己算好的滿級值來對推導結果，是唯一從外部指得出「這段描述被解析
  // 成別的意思」的東西。⚠️ 因此它必須**用 data-game-id 當鍵**，不能用節點 id：管理 ID 是
  // 正本與官方資料表唯一對得起來的鍵（規則 16），拿座標或名稱配對會在同名節點上配錯
  // （光是「所有骰子傷害」就有 15 個）。
  //
  // 形狀先驗再讀，理由同規則 15：`values` 裡某一筆寫成 `null` 時直接讀 `expect.level` 會丟例外。
  const rawOfficial = opts.maxLevelOfficial;
  if (rawOfficial === null) {
    warn('規則 17: 沒有提供 data/maxlevel-official.json，官方滿級值反向驗算未檢查');
  } else if (!isPlainObject(rawOfficial) || !isPlainObject(rawOfficial['values'] ?? {})) {
    push('規則 17: data/maxlevel-official.json 的最外層必須是物件，values 必須是以 gameId 為鍵的物件');
  } else {
    const values = (rawOfficial['values'] ?? {}) as Record<string, unknown>;
    const byGameId = new Map(withText.map(n => [n.gameId, n]));

    // ⚠️ 覆蓋率下限。這個迴圈只走 `official.values` 裡有的項目，所以「把某個節點從夾具裡
    // 刪掉」就等於單獨關掉它的檢查，而且一聲不吭——一個 PR 只要同時改壞 1203 的成長值並
    // 刪掉 `D0060` 這個鍵，CI 全綠。夾具跟資料是分開的兩個檔，這種漏法不需要惡意也會發生。
    // 判準用「maxLevel > 1 的骰子符文」：官方資料表就是對這一類標滿級值的，實測 44/44 全中。
    // （玩家被動沒有官方滿級值可對，不列入——那 40 個要靠規則 9 與人工。）
    const needsOfficial = withText.filter(n => {
      if (n.typeZh !== '骰子符文') return false;
      return n.maxLevel > 1;
    });
    for (const n of needsOfficial) {
      if (!(n.gameId in values)) {
        push(`規則 17: 骰子符文 ${n.id}（${n.gameId}）等級上限大於 1，但 maxlevel-official.json 沒有它的官方滿級值——夾具漏了一項就等於單獨關掉這顆節點的檢查`);
      }
    }

    for (const [gameId, expect] of Object.entries(values)) {
      if (!isPlainObject(expect) || !Number.isInteger(expect['level']) || typeof expect['value'] !== 'number' || typeof expect['unit'] !== 'string') {
        push(`規則 17: maxlevel-official.json 的 ${gameId} 必須是 { level: 整數, value: 數字, unit: 字串 }，實際是 ${JSON.stringify(expect)}`);
        continue;
      }
      const n = byGameId.get(gameId);
      if (!n) { push(`規則 17: 官方滿級值指向不存在的 gameId ${gameId}`); continue; }
      const level = n.maxLevel;
      if (level !== expect['level']) {
        push(`規則 17: 節點 ${n.id}（${gameId}）的等級上限 ${level} 與官方資料表的 ${expect['level']} 不一致`);
        continue;
      }
      let parsedGrowth;
      try { parsedGrowth = parseGrowth(n.description); }
      catch { continue; }   // 成長值格式壞掉是規則 9 的事
      // ⚠️ 上游資源包重新冒出 `{n}` 佔位符時，這裡**不能報錯**：規則 9 對佔位符的政策是
      // 「只警告、不擋 PR」（CLAUDE.md 也記著那個機制要留著），而 parseGrowth 對佔位符
      // 回的正是 growth: null。少了這一段，下一次上游同步只要在這 44 顆裡放回一個佔位符，
      // CI 就會用「描述八成漏了 (+每級增量)」這句錯誤的診斷把 PR 擋死，而規則 9 在同一份
      // 輸出裡說「不擋 PR」——兩條規則自相矛盾。
      if (parsedGrowth.dataIssue === 'placeholder') continue;
      const growth = parsedGrowth.growth;
      if (!growth) {
        push(`規則 17: 節點 ${n.id}（${gameId}）解析不出成長值，但官方資料表寫得出 Lv.${expect['level']} 的滿級值 ${expect['value']}${expect['unit']}——描述八成漏了「(+每級增量)」那一段`);
        continue;
      }
      const actual = maxLevelValue(growth, level);
      if (actual !== expect['value']) {
        push(`規則 17: 節點 ${n.id}（${gameId}）推算的 Lv.${level} 滿級值 ${actual} 與官方資料表的 ${expect['value']} 不一致（growth: 基礎 ${growth.base}／每級 ${growth.perLevel}）`);
      } else if (growth.unit !== expect['unit']) {
        push(`規則 17: 節點 ${n.id}（${gameId}）的成長值單位 ${JSON.stringify(growth.unit)} 與官方資料表的 ${JSON.stringify(expect['unit'])} 不一致`);
      }
    }
  }

  // 規則 18: 解鎖例外表（`data/unlock-exceptions.json`）。
  //
  // 這個檔案不是 SVG 的一部分，`build-data` 讀它時只有一個 `as` 型別斷言——也就是**執行期
  // 零檢查**。它決定哪些節點不列入成本計算，而且 `note` 會直接印在面板與 aria-label 上。
  // 三種寫壞的方式，在這條規則之前全部都是 CI 全綠：
  //
  // 1. **key 打錯**（`"5O08"`）→ 查不到任何節點，那顆骰子安靜地變回「要花核心買」，
  //    整條前置鏈的成本跟著變，而 diff 摘要看不出有動到資料檔。
  // 2. **`unlockVia` 打錯**（`"quests"`）→ 它仍然 `!== 'cost'`，所以成本照樣被排除，
  //    但 `formatUnlockVia` 查不到對應中文，面板會印出字面的 `undefined`。
  // 3. **`note` 空字串或超長** → 面板顯示一段空白或被撐爆的 meta 列；寫成數字或陣列的話
  //    `escapeHtml()` 對它呼叫 `.replace` 而丟例外，詳情面板整個打不開（`.length` 對陣列照樣有值，
  //    只驗長度擋不到）。
  const exceptions = opts.unlockExceptions;
  if (exceptions === null) {
    warn('規則 18: 沒有提供 data/unlock-exceptions.json，解鎖例外表未檢查');
  } else {
    const nodeIds = new Set(nodes.map(n => n.id));
    const VALID_VIA = ['quest', 'default', 'achievement'];
    const VALID_KEYS = ['unlockVia', 'note', 'unlockPaid', 'bypassPrereq'];
    for (const [id, entry] of Object.entries(exceptions)) {
      if (!nodeIds.has(id)) push(`規則 18: 解鎖例外表指向不存在的節點 ${JSON.stringify(id)}`);
      // 'cost' 是預設值，寫進例外表沒有意義，而且會讓人以為它有作用
      if (!VALID_VIA.includes(entry?.unlockVia ?? '')) {
        push(`規則 18: 節點 ${id} 的 unlockVia ${JSON.stringify(entry?.unlockVia)} 不合法，必須是 ${VALID_VIA.join('／')}`);
      }
      const note = entry?.note;
      if (note !== undefined && typeof note !== 'string') {
        push(`規則 18: 節點 ${id} 的 note ${JSON.stringify(note)} 必須是字串`);
      } else if (note !== undefined && (note.length === 0 || note.length > MAX_TEXT_LENGTH)) {
        push(`規則 18: 節點 ${id} 的 note 長度 ${note.length} 不合法（1..${MAX_TEXT_LENGTH}）`);
      }
      // 4. **`unlockPaid`／`bypassPrereq` 寫成非布林**（`"false"`）→ `build-data` 判斷的是
      //    truthiness，非空字串一律為真，於是「我明明寫了 false」變成「已啟用」。
      //    前者決定那筆核心算不算進前置鏈成本、後者決定要不要往上追祖先，兩個都是靜默生效。
      for (const flag of ['unlockPaid', 'bypassPrereq'] as const) {
        const v = (entry as Record<string, unknown> | undefined)?.[flag];
        if (v !== undefined && typeof v !== 'boolean') {
          push(`規則 18: 節點 ${id} 的 ${flag} ${JSON.stringify(v)} 不合法，必須是布林值`);
        }
      }
      // 5. **欄位名打錯**（`bypassPrereqs` 多一個 s）→ 上面那條看不到它（它只認得正確的鍵），
      //    而 `build-data` 讀的也是正確的鍵，於是旗標安靜地變成 undefined。這是第 4 種的鏡像：
      //    第 4 種擋「寫了 false 卻生效」，這條擋「寫了 true 卻沒生效」。
      //    白名單而不是逐個猜錯字——`nodes.json` 的規則 1 也是這樣擋未知欄位的。
      for (const key of Object.keys(entry ?? {})) {
        if (!VALID_KEYS.includes(key)) {
          push(`規則 18: 節點 ${id} 有未知欄位 ${JSON.stringify(key)}，合法欄位只有 ${VALID_KEYS.join('／')}`);
        }
      }
    }
  }

  // 規則 7: 圖示。以 iconsDir 內實際檔案為準做一次全面掃描（而非逐節點重複讀檔／算雜湊），
  // 因為同一張圖示常被多個節點共用（實測有一張被 15 個節點共用），檔案層級的問題只需驗一次。
  // (b)(c)(d) 由 checkHashNamedIconDir() 與規則 21 共用，見該函式說明。
  const referencedIcons = new Set(nodes.map(n => n.icon));
  const iconScan = checkHashNamedIconDir(opts.iconsDir, referencedIcons, { rule: '規則 7', minLongestEdge: MIN_ICON_LONGEST_EDGE });
  iconScan.errors.forEach(push);
  iconScan.warnings.forEach(warn);
  // 規則 7(c) 的 96px 下限是「圖檔本身別太小」，跟「它會被放多大」無關。顯示尺寸自 2026-08-18
  // 改成逐節點寫在正本的 `<image width/height>`（不再由類型推導）之後，那個數字變成**完全沒有
  // 人守**：parseTree 只擋 ≤0／NaN，規則 7 只看檔案。一個 PR 把某個節點寫成 width="500"
  // height="500"，CI 全綠，sprite 會為它開一個 500×500 的分區、拿 104px 的來源拉上去，站台上
  // 就是一塊糊掉的巨型貼圖。這裡補上「顯示尺寸不得超過來源解析度的一半」——跟規則 10 對樞紐圖
  // 的要求同一個標準（來源至少要是顯示尺寸的兩倍，高 DPI 螢幕才不會糊）。
  for (const n of nodes) {
    // 規則 7(a): 節點引用的圖示必須存在於 iconsDir。
    if (!iconScan.hashes.has(n.icon)) { push(`規則 7(a): 節點 ${n.id} 引用的圖示 ${n.icon} 不存在`); continue; }
    // 規則 7(e): 顯示尺寸 × 2 不得超過圖檔解析度。
    const px = iconScan.sizes.get(n.icon);
    if (!px) continue; // 不是有效 PNG／解析度不足——規則 7(c) 已經報過了，這裡不重複
    const [w, h] = n.size;
    if (w * 2 > px.width || h * 2 > px.height) {
      push(
        `規則 7(e): 節點 ${n.id} 的顯示尺寸 ${w}x${h} 相對圖示 ${n.icon} 的解析度 ${px.width}x${px.height} 過大` +
          `（顯示尺寸的兩倍不得超過圖檔解析度，否則高 DPI 螢幕上會糊）`,
      );
    }
  }
  // 規則 7(f): 同一張圖被幾顆節點共用時，顯示尺寸必須一致。sprite 的格子尺寸是按引用者的顯示尺寸
  // 打包的（`build-data` 的 `sizeByHash`），一圖兩種尺寸的話只有一種拿得到對的格子，另一顆會被
  // 從別的尺寸縮放過去畫——高 DPI 下糊掉或過度縮小，而且沒有任何訊息。
  const sizesByIcon = new Map<string, Map<string, string[]>>();
  for (const n of nodes) {
    // 圖不存在（含 href 寫壞、`icon` 被解析成空字串）是 7(a) 的事：不跳過的話所有壞 href 的節點會擠進
    // 同一個空名字的桶，多報一條指著不存在的圖的尺寸衝突。
    if (!iconScan.hashes.has(n.icon)) continue;
    const bySize = sizesByIcon.get(n.icon) ?? new Map<string, string[]>();
    const key = `${n.size[0]}x${n.size[1]}`;
    bySize.set(key, [...(bySize.get(key) ?? []), n.id]);
    sizesByIcon.set(n.icon, bySize);
  }
  for (const [icon, bySize] of sizesByIcon) {
    if (bySize.size > 1) {
      const detail = [...bySize].map(([size, ids]) => `${ids.join('、')} 是 ${size}`).join('；');
      push(`規則 7(f): 圖示 ${icon} 被不同顯示尺寸的節點共用（${detail}），同一張圖只能有一種顯示尺寸`);
    }
  }

  // 規則 10: 中央樞紐。整組是選用的（正本沒有 g.tree-center 時 parseTree 回傳 null），但只要有，
  // 就必須真的畫得出來：圖檔存在且是有效 PNG、放射線接到真實存在的節點。少了任何一項，站台端
  // 只會安靜地畫出破圖或斷腳的樞紐，不會有錯誤訊息——這正是 CI 該擋下來的那種「沉默的壞掉」。
  const center = parsed.meta.center;
  if (center) {
    const centerPath = join(opts.dataDir, center.image);
    let centerBuf: Buffer | null = null;
    try {
      centerBuf = readFileSync(centerPath);
    } catch {
      push(`規則 10: 中央樞紐的圖 ${center.image} 不存在（找不到 ${centerPath}）`);
    }
    if (centerBuf && !readPngSize(centerBuf)) push(`規則 10: 中央樞紐的圖 ${center.image} 不是有效的 PNG`);

    if (centerBuf) {
      // 最低解析度：樞紐圖會被建置期放大到顯示尺寸的兩倍（高 DPI），來源比那還小就只是被
      // 拉糊。節點圖示有規則 7(c) 的 96px 下限守著，樞紐這張過去什麼都沒守。
      const size = readPngSize(centerBuf);
      const [needW, needH] = [center.size[0] * 2, center.size[1] * 2];
      if (size && (size.width < needW || size.height < needH)) {
        push(`規則 10: 中央樞紐的圖 ${center.image} 只有 ${size.width}x${size.height}，小於顯示尺寸的兩倍（${needW}x${needH}）`);
      }
    }

    const byId = new Map(nodes.map(n => [n.id, n]));
    for (const [i, id] of center.links.entries()) {
      const n = byId.get(id);
      if (!n) { push(`規則 10: 中央樞紐的 data-links 指向不存在的節點 ${id}`); continue; }
      // 放射線的終點必須真的落在該節點中心，順序也要跟 data-links 對上——這是規則 5 對一般
      // 邊做的同一件事。站台端是拿 links 的 id 去查節點座標、自己重畫這五條線的，所以正本
      // 這邊畫歪了或把 data-links 順序調換了，站台完全看不出來：正本與線上版會安靜地長得
      // 不一樣，而這份 SVG 正是貢獻者用來確認自己改了什麼的東西。
      const [ex, ey] = center.linkEnds[i]!;
      if (Math.abs(ex - n.x) >= COORD_TOLERANCE || Math.abs(ey - n.y) >= COORD_TOLERANCE) {
        push(`規則 10: 中央樞紐第 ${i + 1} 條放射線的終點 (${ex}, ${ey}) 沒對上 data-links 指定的節點 ${id} 的中心 (${n.x}, ${n.y})`);
      }
    }
    // 樞紐畫的是「五顆起手骰從樹心長出來」，所以連線集合本來就該等於根集合。日後資料改版多一個
    // 分支時，這裡會先亮黃燈提醒一併更新樞紐，而不是讓新分支的根悄悄少一條線。
    const linkSet = new Set(center.links);
    const rootDiff = [
      ...EXPECTED_ROOTS.filter(r => !linkSet.has(r)),
      ...center.links.filter(id => !EXPECTED_ROOTS.includes(id)),
    ];
    if (rootDiff.length > 0) warn(`規則 10: 中央樞紐的連線與預期的根不一致（差異：${rootDiff.join('、')}）`);
  }

  // 規則 5: 邊端點對齊（marker-end 已由 parseTree 在解析階段強制檢查並提早失敗，
  // 走到這裡代表所有邊都已經有 marker-end，此處不需要也不可能再測到缺失的情況）。
  // 回傳「這個座標對上的所有節點」而不是第一個：對上兩顆代表有節點疊在一起，
  // 這條邊接到誰完全取決於它們在檔案裡的先後順序（見 MIN_NODE_DISTANCE 的說明）。
  const at = (x: number, y: number) =>
    nodes.filter(n => Math.abs(n.x - x) < COORD_TOLERANCE && Math.abs(n.y - y) < COORD_TOLERANCE);
  const idEdges: Edge[] = [];
  // 同一條邊寫兩次（Inkscape 複製貼上沒刪乾淨）每一條各自都對得上，下游也不會壞得很明顯：
  // `buildAdjacency` 把同一個父節點推兩次，`/sim` 的「缺少前置」就列兩次同一顆，畫布上同一條線
  // 疊兩次。寫死邊數的測試擋得到，但說不出是哪一條，而且一起改掉數字就過了。
  const edgeSeen = new Set<string>();
  for (const e of edges) {
    const [a, b] = [at(e.from[0], e.from[1]), at(e.to[0], e.to[1])];
    let ambiguous = false;
    for (const [end, hits] of [['起點', a], ['終點', b]] as const) {
      if (hits.length > 1) {
        push(`規則 5: 邊的${end} ${JSON.stringify(e)} 同時對上 ${hits.length} 顆節點（${hits.map(n => n.id).join('、')}），無法判定接到誰`);
        ambiguous = true;
      }
    }
    if (ambiguous) continue;
    if (a.length === 0 || b.length === 0) { push(`規則 5: 邊端點未對齊任何節點中心 ${JSON.stringify(e)}`); continue; }
    const key = `${a[0]!.id}>${b[0]!.id}`;
    if (edgeSeen.has(key)) { push(`規則 5: 邊 ${a[0]!.id} → ${b[0]!.id} 重複出現`); continue; }
    edgeSeen.add(key);
    idEdges.push([a[0]!.id, b[0]!.id]);
  }

  // 規則 6: 無環 + 可達性（data-wip="1" 的節點豁免可達性檢查，讓貢獻者可以先接資料再接線；
  // 這些節點改為列入 warnings，供 PR 摘要顯示「待接線節點」）
  const wip = new Set(nodes.filter(n => n.wip).map(n => n.id));
  for (const id of wip) warn(`規則 6(c): 節點 ${id} 為待接線節點（data-wip="1"），尚未加入圖遍歷，請於 PR 摘要留意`);

  // 規則 6(d): 待接線節點不得出現在任何邊上。
  //
  // ⚠️ 這條是整份規則裡最要緊的一道。`data-wip="1"` 的語意就是「還沒接線」，而規則 6 為它
  // 豁免了「非預期的根」與「從根不可達」兩項檢查——那正是圖結構唯一的守門員。少了這條，
  // 一個 PR 可以：把某顆現有節點標成 wip（於是它斷開上游也不會被抓），再拉一條邊從它接到
  // 別的分支去。結果是 validate 全綠、節點數與邊數都不變、四個不變量都對，而某條前置鏈的
  // 成本被改掉了（review 報告實測：5201 鏈從 66 核心變成 86；那份報告的 66 是 2026-08-21
  // 解鎖例外表擴充前的基準，現在的基準是 42，但這條規則要擋的事情沒變）。
  // 既然 wip 的意思是「沒接線」，那就真的不准它接線——豁免與能力二選一。
  for (const [from, to] of idEdges) {
    if (wip.has(from)) push(`規則 6(d): 節點 ${from} 標了 data-wip="1"（待接線）卻有一條出邊接到 ${to}；wip 節點必須完全不接線`);
    if (wip.has(to)) push(`規則 6(d): 節點 ${to} 標了 data-wip="1"（待接線）卻有一條入邊來自 ${from}；wip 節點必須完全不接線`);
  }
  const ids = nodes.map(n => n.id);
  const { parents, children } = buildAdjacency(idEdges);
  const cycle = detectCycle(ids, children);
  if (cycle) push(`規則 6: 偵測到環 ${cycle.join(' → ')}`);
  const roots = findRoots(ids, parents).filter(id => !wip.has(id));
  const missing = EXPECTED_ROOTS.filter(r => !roots.includes(r));
  const extra = roots.filter(r => !EXPECTED_ROOTS.includes(r));
  if (missing.length > 0) push(`規則 6: 缺少預期的根 ${missing.join(', ')}`);
  if (extra.length > 0) push(`規則 6: 出現非預期的根（可能是斷線節點）${extra.join(', ')}`);
  if (!cycle) {
    for (const id of unreachableFrom(EXPECTED_ROOTS, ids, children)) {
      if (!wip.has(id)) push(`規則 6: 節點 ${id} 從根不可達`);
    }
  }

  // 規則 13: 幾何健全性（畫布尺寸、座標範圍、節點不得重疊）。
  //
  // 這一組守的是「打開 SVG 看到的東西」與「站台算出來的東西」是同一件事。畫布或座標被改壞時
  // 站台只會安靜地把節點畫到視野外或糊成一團，沒有任何一步會說話。
  const vb = parsed.meta.viewBox;
  if (vb.join(' ') !== EXPECTED_VIEWBOX.join(' ')) {
    push(`規則 13: viewBox 必須是 "${EXPECTED_VIEWBOX.join(' ')}"，實際為 "${vb.join(' ')}"（改畫布要連同 CLAUDE.md 的不變量與 E2E 幾何斷言一起改）`);
  }
  const [vx, vy, vw, vh] = EXPECTED_VIEWBOX;
  const inside = (x: number, y: number) => x >= vx && x <= vx + vw && y >= vy && y <= vy + vh;
  for (const n of nodes) {
    if (!inside(n.x, n.y)) push(`規則 13: 節點 ${n.id} 的座標 (${n.x}, ${n.y}) 落在畫布之外`);
  }
  for (const e of edges) {
    if (!inside(e.from[0], e.from[1]) || !inside(e.to[0], e.to[1])) {
      push(`規則 13: 邊的端點落在畫布之外 ${JSON.stringify(e)}`);
    }
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const [a, b] = [nodes[i]!, nodes[j]!];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < MIN_NODE_DISTANCE) {
        push(`規則 13: 節點 ${a.id} 與 ${b.id} 的中心只相距 ${d.toFixed(2)}（至少要 ${MIN_NODE_DISTANCE}），邊會分不清接到哪一顆`);
      }
    }
  }

  // 規則 20: 更新日誌與資料正本的版本欄位一致。
  //
  // 這條擋的不是「日誌寫錯」，是「資料改了、日誌沒改」。那件事沒有任何其他規則看得到：
  // 版本號、節點數、圖示全部是從正本推出來的，只有這份是人手寫的，而漏寫在畫面上跟
  // 「這次沒更新」長得一模一樣。綁法跟規則 17 同一個手法——讓兩份資料互為對方的答案。
  if (opts.changelog === null) {
    warn('規則 20: 沒有提供 data/changelog.json，更新日誌與資料版本的一致性未檢查');
  } else {
    for (const m of checkChangelog(opts.changelog, parsed.meta)) push(`規則 20: ${m}`);
  }

  // 規則 21（`/board` 的純骰子圖）與規則 30（`/dice` 圖鑑的 3D 立體骰子圖）是同一種形狀的
  // 兩條資產路徑：`{節點 id: hash}` 的對應表 ＋ 一個雜湊命名的圖示目錄，所以共用
  // `checkDiceIconMap()`。⚠️ **不要為第二條複製第二份檢查出去**（理由見該函式與
  // `checkHashNamedIconDir()` 的說明）。
  //
  // 「哪些是骰子」只算一次，(a) 與 (h) 共用同一個定義。各算各的話，日後型別名稱一改而只
  // 改到其中一處，就會同時冒出「(a) 要求它要有圖」與「(h) 說這筆是孤兒」兩條互相矛盾的錯誤。
  //
  // ⚠️ 判斷「是不是骰子」只能用 `withText`（type 在文案那一側），而 `withText` 會把
  // 「兩邊沒對齊」與「結構壞掉」的節點濾掉——那兩件事各自有規則 19 與規則 1 在說話，
  // 所以 (h) 要先替它們讓路（見 checkDiceIconMap 裡的說明）。
  const diceIds = new Set(withText.filter(n => n.typeZh === '骰子').map(n => n.id));
  for (const spec of [
    {
      rule: '規則 21',
      mapName: 'data/board-icons.json',
      map: opts.boardIcons,
      purpose: '/board 純骰子圖的對應',
      iconsDir: opts.boardIconsDir,
      iconLabel: '純骰子圖',
    },
    {
      rule: '規則 30',
      mapName: 'data/dice3-icons.json',
      map: opts.dice3Icons,
      purpose: '/dice 圖鑑 3D 骰子圖的對應',
      iconsDir: opts.dice3IconsDir,
      iconLabel: '3D 骰子圖',
    },
  ]) {
    const r = checkDiceIconMap({
      ...spec,
      diceIds,
      textIds,
      geomIds,
      structurallyBad,
      minLongestEdge: MIN_ICON_LONGEST_EDGE,
    });
    r.errors.forEach(m => errors.push(m));
    r.warnings.forEach(warn);
  }

  // 規則 22：玩家被動／支援的升級費用表（`data/passive-upgrade-cost.json`）。
  //
  // 官方表格把共通節點分成 6 個升級類型，而識別一個類型的就是「等級上限」與「解鎖金幣」
  // 這兩個值——那兩個欄位 tree.json 本來就有，所以這份資料刻意不進產物（見 ValidateOpts）。
  // 這條規則守的是那個推導：**每顆可升級的共通節點都要對得到一個 tier，每個 tier 也都要
  // 對得到節點**。少了任一邊，畫面上都不會有東西說話。
  const pu = opts.passiveUpgradeCost;
  if (pu === null || pu === undefined) {
    warn('規則 22: 沒有提供 data/passive-upgrade-cost.json，玩家被動的升級費用未檢查');
  } else if (typeof pu !== 'object' || Array.isArray(pu)) {
    push('規則 22: data/passive-upgrade-cost.json 的最外層必須是物件（含 tiers 與 special 兩個欄位）');
  } else {
    const { tiers: rawTiers, special: rawSpecial } = pu as { tiers?: unknown; special?: unknown };
    if (!isPlainObject(rawTiers)) push('規則 22: data/passive-upgrade-cost.json 的 tiers 必須是以升級類型代號為鍵的物件');
    if (!isPlainObject(rawSpecial)) push('規則 22: data/passive-upgrade-cost.json 的 special 必須是以節點 id 為鍵的物件');

    /** 通過形狀檢查、可以拿去比對節點的 tier。形狀壞掉的那幾筆不進來，免得再噴一輪「對不到 tier」。 */
    const goodTiers = new Map<string, UpgradeTier>();
    for (const [key, raw] of Object.entries(isPlainObject(rawTiers) ? rawTiers : {})) {
      if (!isPlainObject(raw)) { push(`規則 22: 升級類型 ${key} 必須是物件`); continue; }
      const { maxLevel, unlockGold, bands } = raw as { maxLevel?: unknown; unlockGold?: unknown; bands?: unknown };
      let ok = true;
      if (!Number.isInteger(maxLevel) || (maxLevel as number) < 2) {
        push(`規則 22: 升級類型 ${key} 的 maxLevel 必須是 ≥2 的整數，實際是 ${JSON.stringify(maxLevel)}`);
        ok = false;
      }
      if (!Number.isInteger(unlockGold) || (unlockGold as number) < 0) {
        push(`規則 22: 升級類型 ${key} 的 unlockGold 必須是非負整數，實際是 ${JSON.stringify(unlockGold)}`);
        ok = false;
      }
      if (!Array.isArray(bands) || bands.length === 0) {
        push(`規則 22: 升級類型 ${key} 的 bands 必須是非空陣列`);
        ok = false;
      } else {
        for (const b of bands) {
          if (!isPlainObject(b) || !(['from', 'to', 'gold', 'core'] as const).every(
            f => Number.isInteger(b[f]) && (b[f] as number) >= 0)) {
            push(`規則 22: 升級類型 ${key} 有一段區間不是 {from,to,gold,core} 四個非負整數：${JSON.stringify(b)}`);
            ok = false;
          }
        }
      }
      if (!ok) continue;
      const tier = raw as unknown as UpgradeTier;
      // 連續性交給 expandTier——`/sim` 算費用時走的就是它，兩邊各寫一份判斷就會漂移。
      try { expandTier(tier); } catch (e) { push(`規則 22: 升級類型 ${key} 的${(e as Error).message}`); continue; }
      goodTiers.set(key, tier);
    }

    // tier 是用 `(maxLevel, unlockGold)` 線性搜尋出來的，兩個 tier 撞號時哪一個贏完全取決於
    // JSON 的鍵順序——那是「改一行縮排就換一張費用表」等級的脆弱。
    const byKeyPair = new Map<string, string>();
    for (const [key, t] of goodTiers) {
      const pair = `${t.maxLevel}:${t.unlockGold}`;
      const prev = byKeyPair.get(pair);
      if (prev !== undefined) push(`規則 22: 升級類型 ${prev} 與 ${key} 的 (maxLevel, unlockGold) 撞號（都是 ${pair}），查表結果會取決於 JSON 的鍵順序`);
      else byKeyPair.set(pair, key);
    }

    // 節點端：哪些節點該對得到 tier。走 withText（要 maxLevel 與 cost，是文案的地盤）。
    const tierUsed = new Set<string>();
    const uncovered: string[] = [];
    const tierOfNode = new Map<string, string>();
    // ⚠️ `special` 的定義就是「套不進任何 tier 的節點」，所以它們不參與涵蓋率檢查。
    // 不排除的話，一顆放進 special 的玩家被動不是被判「對不到任何升級類型」，就是被判
    // 「一顆節點兩張表」，兩條路都紅，而那份資料是合法的（`levelTableFor()` 執行期也是
    // special 優先）。目前唯一的 special 是 4303（骰子符文，被下面的型別過濾掉），
    // 所以這件事現在不會爆——它擋的是「哪天有一顆被動需要單獨列表」。
    const specialIds = new Set(Object.keys(isPlainObject(rawSpecial) ? rawSpecial : {}));
    for (const n of withText) {
      if (n.typeZh !== '玩家被動' && n.typeZh !== '支援') continue;
      if (n.maxLevel <= 1) continue;
      if (specialIds.has(n.id)) continue;
      // 表格的解鎖那一格就是玩家付的那筆錢；預設／任務解鎖的節點根本沒付過，拿它的解鎖金幣
      // 當 key 在語意上就不成立（同 sumUnlockCost 與 upgradeTableApplies 的排除判準）。
      const exc = opts.unlockExceptions?.[n.id];
      if (exc && exc.unlockVia !== 'cost' && exc.unlockPaid !== true) continue;
      let unlockGold: number;
      try { unlockGold = parseCost(n.costRaw).cost.gold; } catch { continue; }  // 成本格式壞掉是規則 4 的事
      const key = byKeyPair.get(`${n.maxLevel}:${unlockGold}`);
      if (key === undefined) uncovered.push(n.id);
      else { tierUsed.add(key); tierOfNode.set(n.id, key); }
    }
    if (uncovered.length > 0) {
      push(`規則 22: 這些可升級的共通節點對不到任何升級類型（(maxLevel, 解鎖金幣) 查不到表）：${uncovered.join('、')}`);
    }
    for (const key of goodTiers.keys()) {
      if (!tierUsed.has(key)) push(`規則 22: 升級類型 ${key} 沒有任何節點用得到，這一筆是孤兒`);
    }

    // special：官方單獨列出來、套不進任何 tier 的節點（目前只有 4303）。
    const byIdText = new Map(withText.map(n => [n.id, n]));
    for (const [id, raw] of Object.entries(isPlainObject(rawSpecial) ? rawSpecial : {})) {
      if (!isPlainObject(raw)) { push(`規則 22: special 的 ${id} 必須是物件`); continue; }
      const node = byIdText.get(id);
      if (!node) {
        // 規則 19／規則 1 的地盤不重複報（同規則 21(h) 的判準）。
        if (textIds.has(id) !== geomIds.has(id) || structurallyBad.has(id)) continue;
        push(`規則 22: special 的 ${id} 不是（或已不是）節點 id，這筆對應是孤兒`);
        continue;
      }
      const { maxLevel, levels } = raw as { maxLevel?: unknown; levels?: unknown };
      if (maxLevel !== node.maxLevel) {
        push(`規則 22: special 的 ${id} 寫 maxLevel ${JSON.stringify(maxLevel)}，但節點 ${id} 的 maxLevel 是 ${node.maxLevel}`);
        continue;
      }
      if (!Array.isArray(levels)) { push(`規則 22: special 的 ${id} 的 levels 必須是陣列`); continue; }
      // 表格從 Lv.2 起（Lv.1 是解鎖，那是節點自己的 cost），所以第 i 列的 level 必須是 i+2。
      let contiguous = levels.length === node.maxLevel - 1;
      levels.forEach((r, i) => {
        if (!isPlainObject(r) || r['level'] !== i + 2) contiguous = false;
        else if (!(['gold', 'core'] as const).every(f => Number.isInteger(r[f]) && (r[f] as number) >= 0)) {
          push(`規則 22: special 的 ${id} 的 Lv.${i + 2} 的 gold／core 不是非負整數：${JSON.stringify(r)}`);
        }
        // 未知欄位要擋：1.1.0 的寫法是 `"solar": 200`，1.1.2 起改成 `"mythic": {"solar": 200}`。
        // 留一個舊寫法在這裡不會有任何錯誤——那一列的太陽核心只是安靜地從練等費用裡消失。
        else if (Object.keys(r).some(k => !['level', 'gold', 'core', 'mythic'].includes(k))) {
          const bad = Object.keys(r).filter(k => !['level', 'gold', 'core', 'mythic'].includes(k));
          push(`規則 22: special 的 ${id} 的 Lv.${i + 2} 有未知欄位 ${bad.join('、')}`
            + (bad.includes('solar') ? '（超越核心寫成 "mythic": {"solar": N}）' : ''));
        }
        // mythic（超越核心）是**選填**的：只有超越骰子符文的 special 表用得到。但寫了就要能算——
        // 沒登記的 kind 在顯示端印不出名字，`"2000"` 這種字串在加總之後是 NaN，而 NaN 會沿著
        // 加總一路傳到「總資源」那一行，畫面上只會看到一個 NaN，看不出是哪一列寫壞的。
        else if (r['mythic'] !== undefined) {
          const m = r['mythic'];
          if (!isPlainObject(m) || Object.keys(m).length === 0) {
            push(`規則 22: special 的 ${id} 的 Lv.${i + 2} 的 mythic 必須是非空物件（鍵是超越核心種類）：${JSON.stringify(m)}`);
          } else {
            for (const [kind, n] of Object.entries(m)) {
              if (!mythicCoreByKind(kind)) {
                push(`規則 22: special 的 ${id} 的 Lv.${i + 2} 的 mythic 有沒登記的超越核心「${kind}」（見 src/lib/currency.ts 的 MYTHIC_CORES）`);
              } else if (!Number.isInteger(n) || (n as number) <= 0) {
                push(`規則 22: special 的 ${id} 的 Lv.${i + 2} 的 mythic.${kind} 不是正整數：${JSON.stringify(n)}`);
              }
            }
          }
        }
      });
      if (!contiguous) {
        push(`規則 22: special 的 ${id} 的 levels 必須是 Lv.2 到 Lv.${node.maxLevel} 連續，實際有 ${levels.length} 列`);
      }
      // 兩張表同時對得到不是錯——`levelTableFor()` 明確讓 special 優先，語意是確定的。
      // 但很可能其中一張已經過時，所以留一條警告讓它在 PR 摘要上看得見。
      // ⚠️ 這裡查的是「拿掉 special 之後它會落到哪個 tier」，而上面的節點端迴圈已經跳過
      // special 節點，所以 tierOfNode 對它一定是空的——要自己再查一次。
      let unlockGold: number | null = null;
      try { unlockGold = parseCost(node.costRaw).cost.gold; } catch { /* 規則 4 的地盤 */ }
      const clash = unlockGold === null ? undefined : byKeyPair.get(`${node.maxLevel}:${unlockGold}`);
      if (clash !== undefined) {
        warn(`規則 22: 節點 ${id} 同時對得到升級類型 ${clash} 與 special 表；執行期會用 special，但其中一張可能已經過時`);
      }
    }
  }

  // 規則 31：可升級的節點（maxLevel > 1）必須 (a) 查得到逐級升級費用表 (b) 描述解析得出每級成長值。
  //
  // 管 maxLevel 的規則原本各有範圍（15 只管 50 級符文、17 只管符文、22 只管付費解鎖的玩家被動／支援），
  // 剩下的節點——骰子、等級上限不是 50 又不在 special 的符文、預設解鎖卻可升級的被動——把 maxLevel
  // 寫錯時沒有任何規則說話：面板印「等級上限 5」、`/sim` 卻因為查不到表只讓它停在 Lv.1，兩處說法矛盾。
  // (a) 用 `levelTableFor()`、(b) 用 `growthIssue()`，都是站台與 build-data 自己用的那一支，不另寫判準。
  //
  // ⚠️ 讓路：(a) 不看 special 裡的節點（規則 22 驗它的 maxLevel 與逐級表）與付費解鎖的玩家被動／支援
  // （規則 22 的 tier 涵蓋率）；升級花費表本身缺席或形狀壞掉時不看符文（規則 15 已經說了）。
  // (b) 不看符文：規則 17 要求每顆可升級符文都有官方滿級值，解析不出成長值時它的訊息更準。
  {
    const rawRuneTable = opts.upgradeCostTable;
    const runeTable = isPlainObject(rawRuneTable) && isPlainObject(rawRuneTable['appliesTo'])
      && Array.isArray(rawRuneTable['levels']) && rawRuneTable['levels'].every(isPlainObject)
      ? rawRuneTable as unknown as UpgradeCostTable
      : null;
    const rawSpecial31 = isPlainObject(opts.passiveUpgradeCost) ? opts.passiveUpgradeCost['special'] : undefined;
    const special31 = new Set(Object.keys(isPlainObject(rawSpecial31) ? rawSpecial31 : {}));
    for (const n of withText) {
      if (n.maxLevel <= 1) continue;
      const problems: string[] = [];
      const exc = opts.unlockExceptions?.[n.id];
      const paid = !exc || exc.unlockVia === 'cost' || exc.unlockPaid === true;
      const shared = n.typeZh === '玩家被動' || n.typeZh === '支援';
      const tableIsOthers = special31.has(n.id) || (shared && paid) || (n.typeZh === '骰子符文' && runeTable === null);
      if (!tableIsOthers) {
        // type 不合法是規則 3、成本寫壞是規則 4 的地盤：兩者都只跳過 (a)，(b) 照查——不然同一顆節點
        // 的成長值問題要等貢獻者修完前一個錯、下一輪 CI 才說。也不能讓 typeOfZh() 的例外丟出去：
        // 驗證器丟例外的話前面累積的錯誤全部不見。
        let costNode = null;
        try {
          costNode = {
            id: n.id, type: typeOfZh(n.typeZh), maxLevel: n.maxLevel, unlockCost: parseCost(n.costRaw).cost,
            ...(exc ? { unlockVia: exc.unlockVia as UnlockVia } : {}),
            ...(exc?.unlockPaid === true ? { unlockPaid: true as const } : {}),
          };
        } catch { /* 見上 */ }
        // tiers／special 傳空的：走到這裡的節點不在 special 裡，也不是 tierKeyOf() 收的付費玩家被動／支援，
        // 兩張表本來就查不到它——查得到的只剩符文表。
        if (costNode && !levelTableFor(costNode, { note: '', source: '', tiers: {}, special: {} }, runeTable)) {
          problems.push('查不到逐級升級費用表（`/sim` 只讓它停在 Lv.1）');
        }
      }
      if (n.typeZh !== '骰子符文') {
        let parsed;
        try { parsed = parseGrowth(n.description); } catch { parsed = null; }   // 規則 9 的地盤
        if (parsed && growthIssue(parsed, n.maxLevel) === 'no-growth') {
          problems.push('描述解析不出每級成長值（少了「(+每級增量)」，面板那行成長值整條不見）');
        }
      }
      if (problems.length > 0) {
        push(`規則 31: 節點 ${n.id}（${n.name}，${n.typeZh}）的等級上限是 ${n.maxLevel}，但${problems.join('、而且')}——等級上限寫錯的話改回 1`);
      }
    }
  }

  // 規則 23：骰子基本能力值與強化數據（`data/dice-stats.json`）。
  //
  // 跟規則 22 那份資料一樣不進 tree.json——`/dice` 是靜態頁，建置期直接讀 `data/`，不吃
  // tree.json 那個只剩不到 1.5KB 的 gzip 預算。代價同樣是「表與節點對不上」在產物層面零痕跡：
  // 漏一顆骰子，那張卡片就是少一塊數值區，跟「官方沒給這顆數值」長得一模一樣；多一筆孤兒
  // 則永遠不會有人看到。所以這條規則是雙向的。
  //
  // ⚠️ 它以 **gameId** 為鍵，不是節點 id——這份資料是拿官方資料表對出來的，而任何跟官方表
  // 的對帳一律用 gameId（逐筆雙射，用名稱會配錯）。規則 19 抓的是 SVG↔nodes 的殘餘，
  // 對這張表的殘餘視而不見。
  //
  // 子規則：(a) 骰子漏一筆／(b) 表自己的孤兒 entry／(c) name 與節點不符／(d) entry 結構／
  // (e) stat 欄位型別／(f) 同一顆骰子的 label 撞號／(g) 四檔值要嘛全有要嘛全無／(h) 未知欄位／
  // (i) 四檔反推得出成長參數（/board 數值卡片靠它算中間值，src/lib/dice-calc.ts）。
  const diceStats = opts.diceStats;
  /** 規則 23(k) 收集的 `key → 名稱`，規則 35(e) 拿來驗譯文的鍵。 */
  const statKeyLabel = new Map<string, { gameId: string; label: string }>();
  if (diceStats === null || diceStats === undefined) {
    warn('規則 23: 沒有提供 data/dice-stats.json，骰子基本能力值未檢查');
  } else if (typeof diceStats !== 'object' || Array.isArray(diceStats)) {
    push('規則 23: data/dice-stats.json 的最外層必須是以 gameId 為鍵的物件');
  } else {
    const entries = Object.entries(diceStats as Record<string, unknown>);
    const entryIds = new Set(entries.map(([g]) => g));
    // 判斷「是不是骰子」跟規則 21 用同一個定義（見那裡的說明：type 在文案那一側，
    // 所以只能走 withText，而 withText 濾掉的那些各自有規則 19 與規則 1 在說話）。
    const diceNodes = withText.filter(n => n.typeZh === '骰子');

    // (a) 每一顆骰子節點的 gameId 都要在表裡有一筆。訊息同時印 gameId 與節點 id：
    // 貢獻者手上是官方資料表（只有 gameId），維護者手上是正本（只有節點 id）。
    for (const n of diceNodes) {
      if (!entryIds.has(n.gameId)) push(`規則 23(a): 骰子 ${n.gameId}（節點 ${n.id} ${n.name}）在 data/dice-stats.json 沒有對應的數值`);
    }

    // (b) 反方向。跟規則 21(h) 一樣要先替規則 19 與規則 1 讓路：那兩者濾掉的節點在
    // `diceNodes` 裡不存在，照樣報下去的話「nodes.json 漏一筆文案」就會多出一條指向這份表的
    // 假錯誤，把真正的原因埋掉。所以只認「這個 gameId 在整份正本裡完全找不到」。
    const gameIdEverywhere = new Set(Object.values(nodeText as Record<string, { gameId?: unknown }>)
      .map(v => v?.gameId).filter((g): g is string => typeof g === 'string'));
    const diceGameIds = new Set(diceNodes.map(n => n.gameId));
    //
    // ⚠️ 「在正本裡完全找不到」這一半要先確認規則 19 與規則 1 沒話說。這份表以 gameId 為鍵，
    // 而 gameId 住在 nodes.json 裡——nodes.json 漏一筆文案時，那顆骰子的 gameId 會跟著從整份
    // 正本消失，於是那一筆變成「找不到對應的節點」。實測：刪掉 1001 的文案 → 規則 23 多噴
    // 一條指著 D000 的假錯誤，把規則 19 那句真正的原因埋掉。
    const yielded = structurallyBad.size > 0
      || [...geomIds].some(id => !textIds.has(id))
      || [...textIds].some(id => !geomIds.has(id));
    for (const g of entryIds) {
      if (diceGameIds.has(g)) continue;
      if (gameIdEverywhere.has(g)) {
        push(`規則 23(b): data/dice-stats.json 的 ${g} 不是（或已不是）骰子節點，這筆數值是孤兒`);
      } else if (!yielded) {
        push(`規則 23(b): data/dice-stats.json 的 ${g} 在正本裡找不到對應的節點，這筆數值是孤兒`);
      }
    }

    const nodeByGameId = new Map(diceNodes.map(n => [n.gameId, n]));
    for (const [gameId, raw] of entries) {
      if (!isPlainObject(raw)) { push(`規則 23(d): data/dice-stats.json 的 ${gameId} 必須是物件`); continue; }
      const e = raw as { name?: unknown; note?: unknown; stats?: unknown };

      // (c) gameId 對得上但名字不一樣＝有人改了節點名沒同步這份表，或這一列根本抄錯行。
      // 兩者都會讓玩家在卡片上看到別顆骰子的數值，而 gameId 對得上所以 (a)(b) 全程沉默。
      const node = nodeByGameId.get(gameId);
      if (node && e.name !== node.name) {
        push(`規則 23(c): data/dice-stats.json 的 ${gameId} 寫的名稱是 ${JSON.stringify(e.name)}，正本節點 ${node.id} 叫 ${JSON.stringify(node.name)}`);
      }

      // (h) entry 的未知欄位。理由同下面 stat 那一層：這份表是社群 PR 直接改的，而多寫一個
      // 欄位的後果是「我明明填了，畫面上就是沒有」——寫錯的那個名字沒有任何東西會提起它。
      for (const k of Object.keys(e)) {
        if (k !== 'name' && k !== 'note' && k !== 'stats') push(`規則 23(h): ${gameId} 有未知欄位 ${JSON.stringify(k)}`);
      }
      if (e.note !== undefined && (typeof e.note !== 'string' || e.note.length === 0)) {
        // 空字串是 falsy，會安靜地通過「有沒有備註」那種判斷——同 nodes.json 選用欄位的規矩：
        // 不用時整個省略，不可寫 ""。
        push(`規則 23(d): ${gameId} 的 note 若存在就必須是非空字串（不用時整個省略）`);
      }
      if (!Array.isArray(e.stats) || e.stats.length === 0) { push(`規則 23(d): ${gameId} 的 stats 必須是非空陣列`); continue; }

      const labelSeen = new Set<string>();
      const keySeen = new Set<string>();
      for (const [i, s] of (e.stats as unknown[]).entries()) {
        if (!isPlainObject(s)) { push(`規則 23(e): ${gameId} 的第 ${i + 1} 項數值必須是物件`); continue; }
        const st = s as Record<string, unknown>;
        // (k) `key` 是這一項的穩定鍵（客戶端的 localization key；客戶端沒有這個詞時用 `site_` 開頭的自訂鍵）。
        // 譯文（`data/locales/<語言>/dice-stats.json`，規則 35(e)）以它為鍵，不用繁中名稱。
        // 同一個鍵在每顆骰子都必須是同一個名稱：譯文是一鍵一譯，鍵對到兩個名稱時其中一顆的譯名就是錯的。
        const key = st['key'];
        if (typeof key !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
          push(`規則 23(k): ${gameId} 的第 ${i + 1} 項數值的 key 必須是英文字母開頭的 ASCII 識別字（客戶端 localization key，或 site_ 開頭）`);
        } else {
          if (keySeen.has(key)) push(`規則 23(k): ${gameId} 有兩項數值的 key 都是 ${JSON.stringify(key)}`);
          keySeen.add(key);
          const lb = st['label'];
          if (typeof lb === 'string') {
            const prev = statKeyLabel.get(key);
            if (prev !== undefined && prev.label !== lb) push(`規則 23(k): key ${JSON.stringify(key)} 在 ${prev.gameId} 叫 ${JSON.stringify(prev.label)}、在 ${gameId} 叫 ${JSON.stringify(lb)}（一個 key 只能對一個名稱）`);
            else if (prev === undefined) statKeyLabel.set(key, { gameId, label: lb });
          }
        }
        for (const k of ['label', 'base'] as const) {
          if (typeof st[k] !== 'string' || (st[k] as string).length === 0) push(`規則 23(e): ${gameId} 的第 ${i + 1} 項數值的 ${k} 必須是非空字串`);
        }
        // (f) 同一顆骰子兩個同名項目：畫面上是兩顆一模一樣的 pill，而查值查到哪一個
        // 完全取決於陣列順序。
        const label = st['label'];
        if (typeof label === 'string') {
          if (labelSeen.has(label)) push(`規則 23(f): ${gameId} 有兩項數值都叫 ${JSON.stringify(label)}`);
          labelSeen.add(label);
        }
        // (g) 官方的「骰子強化數據」分頁要嘛收錄了這一項（四個檔位的值都有），要嘛完全沒收錄
        // （＝固定值）。中間狀態代表落地時漏了一欄，而**畫面上看不出來**：statValue() 對缺少
        // 的檔位刻意退回基礎值（固定項目必須這樣才不會留下空白的 pill），所以「漏一檔」看起來
        // 就只是「這一檔剛好沒變」。渲染端必須寬容，閘門就不能寬容。
        const MODES = ['dice7', 'lv15', 'lv15dice7'] as const;
        const have = MODES.filter(k => st[k] !== undefined);
        if (have.length > 0 && have.length < MODES.length) {
          push(`規則 23(g): ${gameId} 的 ${JSON.stringify(label)} 只有 ${have.join('、')}，四個檔位的值要嘛全有要嘛全無`);
        }
        // 三個檔位 ＋ 兩條官方成長規則原文，都是「有就必須是非空字串」。
        // ⚠️ 成長規則不可以放過空字串：`growthNote()` 用的是 `??`，`""` 不會被換成「—」，
        // pill 的 title 會變成「骰點：／強化：無變化」，而 CI 全綠（同 (d) 對 note 的判準）。
        for (const k of [...MODES, 'diceGrowth', 'spGrowth'] as const) {
          if (st[k] !== undefined && (typeof st[k] !== 'string' || (st[k] as string).length === 0)) {
            push(`規則 23(e): ${gameId} 的 ${JSON.stringify(label)} 的 ${k} 必須是非空字串`);
          }
        }
        // (h) 未知欄位。這條是 (g) 的補完，不是潔癖：(g) 抓的是「三個檔位鍵只對了一部分」，
        // **三個全部打錯**時 `have.length` 是 0，(g) 完全沉默，那一項會被 `isFixed()` 判成
        // 固定值——正是 (g) 說閘門不可以寬容的那種「畫面上跟『它本來就不會變』一模一樣」。
        const KNOWN = new Set(['label', 'key', 'base', ...MODES, 'diceGrowth', 'spGrowth']);
        for (const k of Object.keys(st)) {
          if (!KNOWN.has(k)) push(`規則 23(h): ${gameId} 的 ${JSON.stringify(label)} 有未知欄位 ${JSON.stringify(k)}`);
        }

        // (i) 四檔必須反推得出成長參數。/board 的數值卡片用 deriveParams() 從四檔還原「每骰點」
        // 「每級強化」兩個 Δ 來算中間值；四檔各自是合法字串、上面每一條都沉默，但兩軸不可加或
        // 攻擊間隔不是 ÷7 時，卡片會在四個角以外安靜地算錯。
        // ⚠️ 只在形狀完好時才驗：(e)(g) 已經說話的那一項再疊一條只會把真正的原因埋掉。
        const tiers = [st['base'], ...MODES.map(k => st[k])];
        if (typeof label === 'string' && tiers.every(v => typeof v === 'string' && v.length > 0)) {
          try {
            deriveParams(st as unknown as DiceStat);
          } catch (err) {
            push(`規則 23(i): ${gameId} 的 ${JSON.stringify(label)} 四個檔位反推不出成長參數：${(err as Error).message}`);
          }
        }

        // (j) spGrowth 的文字要跟四檔一致。/dice 的「局內強化每升 1 級」直接印 spGrowth（客戶端
        // _UpAdd 原值），/board 用的是從四檔反推的 perLevel——改了四檔沒改文字的話，兩頁會安靜地
        // 各說各話，而 (e)(i) 都不會出聲。固定項目（沒有四檔）不准寫「每強化1級」：pill 不會變，
        // 那一行卻說它會長。
        if (typeof label === 'string' && typeof st['spGrowth'] === 'string') {
          const sg = st['spGrowth'];
          const m = SP_STEP.exec(sg);
          let p: StatParams | null = null;
          try { p = deriveParams(st as unknown as DiceStat); } catch { /* (i) 已經說話 */ }
          if (p !== null && p.kind !== 'pending') {
            const perLevel = p.kind === 'const' ? 0 : p.perLevel;
            const said = m ? parseNumber(m[1]!.replace(/^\+/, ''))?.value : sg === '無變化' ? 0 : undefined;
            if (said === undefined) {
              push(`規則 23(j): ${gameId} 的 ${JSON.stringify(label)} 的 spGrowth ${JSON.stringify(sg)} 不是「每強化1級：<數值>」或「無變化」`);
            } else if (Math.abs(said - perLevel) > 1e-6 || (m !== null && perLevel === 0)) {
              push(`規則 23(j): ${gameId} 的 ${JSON.stringify(label)} 的 spGrowth 寫 ${JSON.stringify(sg)}，四個檔位算出的每級強化是 ${perLevel}`);
            }
          }
        }
      }
    }
  }

  // 規則 24：v1.1.2 候選池與已格式化文本各自保存；Augment 子項巢狀於父戰術。
  if (opts.tactics === null) {
    warn('規則 24: 沒有提供 data/tactics.json，戰術未檢查');
  } else {
    const parents = Array.isArray(opts.tactics) ? opts.tactics : [];
    const optionParents = new Map<unknown, string>();
    const flattened = parents.flatMap((parent: unknown) => {
      if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return [parent];
      const rec = parent as Record<string, unknown>;
      if (rec.options === undefined) return [parent];
      if (!Array.isArray(rec.options) || rec.options.length === 0) {
        push(`規則 24(i): data/tactics.json 的 ${rec.id} 的 options 必須是非空陣列`);
        return [parent];
      }
      for (const option of rec.options) optionParents.set(option, String(rec.id));
      return [parent, ...rec.options];
    });
    const scan = checkIconedRecordList(Array.isArray(opts.tactics) ? flattened : opts.tactics, {
      rule: '規則 24',
      file: 'data/tactics.json',
      iconsDir: opts.tacticIconsDir,
      idPattern: /^[1-9]\d*(-[1-9]\d*)?$/,
      knownKeys: ['id', 'name', 'stage', 'availability', 'versus', 'coop', 'gameId', 'icon', 'dataIssue', 'options', 'text'],
      requiredText: ['id', 'name', 'gameId'],
      optionalText: ['versus', 'coop', 'text'],
      markupKeys: ['versus', 'coop', 'text'],
      whitelist,
      // Index 9 / 40 官方共用 SpawnAltar；不得放寬其他重複圖。
      sharedIconIds: [['9', '40']],
    });
    scan.errors.forEach(push);
    scan.warnings.forEach(warn);

    const stages = new Set(['前期', '中期', '後期', '終盤']);
    const modeKeys = ['versus', 'coopNormal', 'coopHard'];
    const inactive = new Set(['2', '3', '4', '5', '8', '13', '15', '58', '59', '60', '61', '63', '65', '66', '70']);
    for (const rec of scan.records) {
      const id = rec.id as string;
      const parent = optionParents.get(rec);
      if (parent !== undefined) {
        const keys = new Set(['id', 'name', 'text', 'gameId', 'icon']);
        for (const key of Object.keys(rec)) {
          if (!keys.has(key)) push(`規則 24(i): data/tactics.json 的子選項 ${id} 有未知欄位 "${key}"，階段與模式繼承父戰術`);
        }
        if (!id.startsWith(`${parent}-`)) push(`規則 24(i): data/tactics.json 的子選項 ${id} 不屬於母條目 ${parent}`);
        if (typeof rec.text !== 'string' || !rec.text.trim()) push(`規則 24(i): data/tactics.json 的子選項 ${id} 的 text 必須是非空字串`);
        continue;
      }
      if (id.includes('-')) push(`規則 24(i): data/tactics.json 的子選項 ${id} 必須放在母條目的 options 內`);
      if (rec.text !== undefined) push(`規則 24(e): data/tactics.json 的 ${id} 有未知欄位 "text"`);
      if (!stages.has(rec.stage as string)) push(`規則 24(e): data/tactics.json 的 ${id} 的 stage ${JSON.stringify(rec.stage)} 不是四個階段之一`);
      const availability = rec.availability;
      if (!availability || typeof availability !== 'object' || Array.isArray(availability)) {
        push(`規則 24(j): data/tactics.json 的 ${id} 的 availability 必須是三模式布林物件`);
      } else {
        const modes = availability as Record<string, unknown>;
        if (Object.keys(modes).some(key => !modeKeys.includes(key)) || modeKeys.some(key => typeof modes[key] !== 'boolean')) {
          push(`規則 24(j): data/tactics.json 的 ${id} 的 availability 必須完整指定 versus / coopNormal / coopHard 布林值`);
        }
        if (!modeKeys.some(key => modes[key] === true)) push(`規則 24(j): data/tactics.json 的 ${id} 三模式皆未啟用，刻意不落地，整筆移除`);
        if (modes.versus === true && rec.versus === undefined) push(`規則 24(j): data/tactics.json 的 ${id} 對戰可用卻沒有 versus`);
        if ((modes.coopNormal === true || modes.coopHard === true) && rec.coop === undefined) push(`規則 24(j): data/tactics.json 的 ${id} 合作可用卻沒有 coop`);
      }
      if (inactive.has(id)) push(`規則 24(j): data/tactics.json 的 ${id} 在 v1.1.2 未啟用，刻意不落地，整筆移除`);
      if (rec.dataIssue !== undefined && rec.dataIssue !== 'upstream-icon') {
        push(`規則 24(e): data/tactics.json 的 ${id} 的 dataIssue ${JSON.stringify(rec.dataIssue)} 不是已知的標記`);
      }
    }
    const nine = scan.records.find(rec => rec.id === '9');
    const forty = scan.records.find(rec => rec.id === '40');
    if (nine && forty && nine.icon !== forty.icon) push('規則 24(g): data/tactics.json 的 9 與 40 必須共用官方 SpawnAltar 圖示');
  }

  // 規則 25：Boss（`data/boss.json` ＋ `data/boss-icons/`）。
  //
  // 跟規則 24 是同一種資料檔，差別只有欄位與 id 形狀，所以通用檢查全部走
  // checkIconedRecordList()——那一支的內容一條都不准複製第二份出來，複製就一定漂移
  // （規則 7 與 21 曾經是兩份，漂移的結果寫在 checkHashNamedIconDir() 的說明裡）。
  //
  // ⚠️ **這裡自己寫的只有 `difficulty` 的枚舉那一條**，界線跟規則 24 一模一樣：通用函式管
  // 「欄位在不在、型別對不對、圖對不對得上」，**這一層管的是這份資料自己的語意**——規則 24
  // 的 (e) 階段／模式、(i) 子選項、(j) 模式⟺合作效果都在這一層，`difficulty` 是同一類東西。
  // 少了它，`difficulty: "普通"` 會通過每一條通用檢查（它是非空字串、不是未知欄位），然後
  // 那一隻 Boss 在畫面上**兩組都不屬於**、安靜地整筆消失（2026-09-06 加難度分組時的新語意）。
  // `kind`（2026-10-04 改成怪物圖鑑、收進一般怪物時加的）是同一類東西、同一個理由：
  // 打錯字的那一筆四組都不屬於。除了這兩條之外仍然一條都不要加。
  if (opts.boss === null) {
    warn('規則 25: 沒有提供 data/boss.json，Boss 未檢查');
  } else {
    const scan = checkIconedRecordList(opts.boss, {
      rule: '規則 25',
      file: 'data/boss.json',
      iconsDir: opts.bossIconsDir,
      idPattern: /^[1-9]\d*$/,
      knownKeys: ['id', 'name', 'effect', 'gameId', 'kind', 'icon', 'difficulty'],
      requiredText: ['id', 'name', 'effect', 'gameId', 'kind', 'difficulty'],
      markupKeys: ['effect'],
      whitelist,
    });
    scan.errors.forEach(push);
    scan.warnings.forEach(warn);

    // 寫法比照規則 24(e) 的 STAGES：訊息指名 id，這份檔案沒有鍵，只說「某一筆的難度不合法」
    // 等於要人自己在 21 筆裡數。
    const DIFFICULTIES = new Set(['一般', '困難', '地獄']);
    const MONSTER_KINDS = new Set(['一般怪物', '首領']);
    for (const rec of scan.records) {
      const difficulty = rec.difficulty as string;
      if (!DIFFICULTIES.has(difficulty)) {
        push(`規則 25(e): data/boss.json 的 ${rec.id as string} 的 difficulty ${JSON.stringify(difficulty)} 不是「一般」、「困難」或「地獄」`);
      }
      const kind = rec.kind as string;
      if (!MONSTER_KINDS.has(kind)) {
        push(`規則 25(e): data/boss.json 的 ${rec.id as string} 的 kind ${JSON.stringify(kind)} 不是「一般怪物」或「首領」`);
      }
      // 兩欄各自合法還不夠：/boss 只有四組（一般怪物／首領・一般／首領・困難／首領・地獄），兩欄分開驗
      // 會放行「一般怪物＋困難」與「一般怪物＋地獄」，那一筆四組都不屬於、畫面上整筆消失。
      // 新增組合時 `src/lib/battle-i18n.ts` 的 BOSS_GROUPS（與 `boss.group.*` 組名）和這裡要一起改。
      if (kind === '一般怪物' && difficulty !== '一般') {
        push(`規則 25(e): data/boss.json 的 ${rec.id as string} 的 kind「一般怪物」只能搭配 difficulty「一般」（/boss 沒有困難或地獄的一般怪物組），目前是 ${JSON.stringify(difficulty)}`);
      }
    }
  }

  // 規則 26：前置節點的等級條件（`data/prereq-ranks.json`）。
  //
  // 骰子樹的邊只表達得出「那顆要先解開」，表達不出「而且要練到 Lv.50」——太陽骰子（1501）
  // 的解鎖條件除了 1301／1401 兩條入邊之外，還要求 1201 子彈傷害%增加練滿 50 級（客戶端
  // `DiceTreeNodeTable` 的 `NeedNode`／`NeedNodeRank`）。正本 SVG 與 nodes.json 都沒有欄位
  // 放得下它，所以它跟 unlock-exceptions.json 一樣是一份**沒有自動來源**的資料，而
  // `build-data` 讀它時只有一個 `as` ＝執行期零檢查。五種寫壞法在這條規則之前全部 CI 全綠：
  //
  // 1. **外層 id 打錯** → 那個條件掛在一顆不存在的節點上，1501 安靜地變回「只要兩條入邊」，
  //    `/tree` 的前置鏈少算 46 萬金幣、`/sim` 讓玩家直接點開它。
  // 2. **內層 id 打錯** → 條件永遠不成立，1501 從此點不開，畫面上跟「前置還沒解完」一模一樣。
  // 3. **內層 id 不是外層節點的祖先** → 玩家被要求去練一顆跟這條鏈無關的節點，
  //    而「一鍵點亮」會把那段升級費用拉進計畫裡（成本憑空多一段）。
  // 4. **rank 寫 1（或不是整數）** → rank 1 就是「解鎖」，骰子樹的邊已經表達過了；
  //    留著只是多一份會漂移的複本，而且面板會印出「需達 Lv.1」這種看不懂的話。
  // 5. **rank 超過該前置節點的 maxLevel** → 條件永遠達不到，同第 2 種。
  //
  // ⚠️ 祖先關係用既有的 `prerequisiteChain()` 判，不另外寫第二份圖遍歷：兩份實作對
  // 「多重前置」「環」的處理一旦漂開，validate 與站台就會對同一份資料給出不同的前置鏈。
  // 刻意**不帶 bypass**：客戶端的 NeedNode 列得出只經由可直接領的節點才是祖先的那顆，擋掉它等於
  // 讓 CI 否決正本資料。站台那邊（`computeSelection()`／`pathTo()`）因此會把練等目標連同它的前置一起併進鏈。
  const rawPrereqRanks = opts.prereqRanks;
  if (rawPrereqRanks === null) {
    warn('規則 26: 沒有提供 data/prereq-ranks.json，前置等級條件未檢查');
  } else if (!isPlainObject(rawPrereqRanks)) {
    push('規則 26: data/prereq-ranks.json 的最外層必須是物件（含 note／source／ranks 三個欄位）');
  } else {
    // 白名單而不是逐個猜錯字（同規則 18 的未知欄位那條）：`ranks` 打成 `rank` 的話整份條件
    // 讀不到，而檔案本身仍然是合法 JSON、每一筆內容也都還在。
    const TOP_KEYS = ['note', 'source', 'ranks'];
    for (const key of Object.keys(rawPrereqRanks)) {
      if (!TOP_KEYS.includes(key)) {
        push(`規則 26: data/prereq-ranks.json 有未知的最外層欄位 ${JSON.stringify(key)}，合法欄位只有 ${TOP_KEYS.join('／')}`);
      }
    }
    const rawRanks = rawPrereqRanks['ranks'];
    if (!isPlainObject(rawRanks)) {
      push('規則 26: data/prereq-ranks.json 的 ranks 必須是以節點 id 為鍵的物件');
    } else {
      const byIdRank = new Map(withText.map(n => [n.id, n]));
      for (const [id, raw] of Object.entries(rawRanks)) {
        const node = byIdRank.get(id);
        if (!node) {
          // 規則 19／規則 1 的地盤不重複報（同規則 22 special 與規則 21(h) 的判準）。
          if (textIds.has(id) !== geomIds.has(id) || structurallyBad.has(id)) continue;
          push(`規則 26: ranks 的 ${id} 不是（或已不是）節點 id，這筆條件是孤兒`);
          continue;
        }
        if (!isPlainObject(raw)) {
          push(`規則 26: ranks 的 ${id} 必須是以前置節點 id 為鍵的物件`);
          continue;
        }
        const ancestors = prerequisiteChain(id, parents);
        for (const [prereqId, rank] of Object.entries(raw)) {
          // 先擋「列自己」：祖先集合含節點本身，不先問這一句的話它會安靜地通過祖先檢查。
          if (prereqId === id) {
            push(`規則 26: ranks 的 ${id} 把自己列成前置`);
            continue;
          }
          const prereq = byIdRank.get(prereqId);
          if (!prereq) {
            if (textIds.has(prereqId) !== geomIds.has(prereqId) || structurallyBad.has(prereqId)) continue;
            push(`規則 26: ranks 的 ${id} 指向不存在的前置節點 ${JSON.stringify(prereqId)}`);
            continue;
          }
          if (!ancestors.has(prereqId)) {
            push(`規則 26: ranks 的 ${id} 要求的 ${prereqId} 不是它的祖先，這個條件永遠不會出現在 ${id} 的前置鏈上`);
            continue;
          }
          if (!Number.isInteger(rank) || (rank as number) < 2) {
            push(`規則 26: ranks 的 ${id} 對 ${prereqId} 的等級 ${JSON.stringify(rank)} 不合法，必須是 ≥2 的整數（rank 1 就是「解鎖」，骰子樹的邊已經表達過了）`);
          } else if ((rank as number) > prereq.maxLevel) {
            push(`規則 26: ranks 的 ${id} 要求 ${prereqId} 達到 Lv.${rank}，但 ${prereqId} 的等級上限是 ${prereq.maxLevel}`);
          }
        }
      }
    }
  }

  // 規則 27：裂縫商店（`data/rift-shop.json` ＋ `data/rift-shop-icons/`）。
  //
  // 第五條資產路徑，跟規則 24／25 同一種資料檔，所以通用檢查一樣全部走
  // checkIconedRecordList()。跟前兩條的差別只有兩件，兩件都寫在這一層：
  //
  // 1. **圖示是多對一**（39 張 ↔ 61 筆）。客戶端只給 `*Low` 畫圖，同一個效果的三個檔位
  //    在遊戲裡本來就是同一張圖，所以傳 `sharedIconKey`（`riftIconGroup`）放行同組之間的共用。
  //    ⚠️ 不是把 (g) 關掉——跨不同名字共用仍然是抄錯，見那一支的說明。
  // 2. **階級是這份資料自己的語意軸**（同規則 25 的 `difficulty`）：(i) 管階級與權重的
  //    自洽、(j) 管同名多筆的檔位。少了這兩條，兩種寫壞法都會 CI 全綠：
  //    - `grade: "普通"` → 那一筆在 `/rift-shop` 的三組裡**哪一組都不屬於**，安靜地整筆
  //      消失（跟規則 25 記過的失敗一模一樣）。
  //    - 強化彈的三筆有兩筆寫成「稀有」→ 畫面上同一組出現兩張同名同圖的卡片，而 (g) 因為
  //      同名共用是合法的、不會說話。
  //
  // weight 一致也刻意**不寫死 30／70／100／200 與 30／20／10 這些數字**，改驗「同一階級內的
  // weight 必須一致」：寫死的話上游調一次價就整片紅，而真正會壞畫面的是「同階級不同權重」
  // ——那代表階級與權重的對應關係崩了，分組的前提就不成立。價格只驗它是非負整數；
  // `modes` 必填、非空、只含 coopHard／coopHell／arena、不重複；`cost` 為 0 時必須有非 0 的 `mutation`。
  if (opts.riftShop === null) {
    warn('規則 27: 沒有提供 data/rift-shop.json，裂縫商店未檢查');
  } else {
    const scan = checkIconedRecordList(opts.riftShop, {
      rule: '規則 27',
      file: 'data/rift-shop.json',
      iconsDir: opts.riftShopIconsDir,
      idPattern: /^[1-9]\d*$/,
      knownKeys: ['id', 'name', 'grade', 'cost', 'weight', 'effect', 'gameId', 'icon', 'modes', 'mutation'],
      requiredText: ['id', 'name', 'grade', 'effect', 'gameId'],
      markupKeys: ['effect'],
      whitelist,
      sharedIconKey: { label: '檔位組（gameId 去掉 Low／Mid／High）', of: riftIconGroup },
    });
    scan.errors.forEach(push);
    scan.warnings.forEach(warn);

    const GRADES = new Set(['一般', '稀有', '傳說']);
    const weightByGrade = new Map<string, { weight: number; id: string }>();
    for (const rec of scan.records) {
      const id = rec.id as string;
      const grade = rec.grade as string;
      if (!GRADES.has(grade)) {
        push(`規則 27(e): data/rift-shop.json 的 ${id} 的 grade ${JSON.stringify(grade)} 不是「一般」「稀有」「傳說」之一`);
        continue;
      }
      // cost／weight 是數字欄位，checkIconedRecordList 的 requiredText 驗不到它們
      // （那一支只認非空字串）——寫成 `"30"` 或 `null` 都得在這裡擋下來。
      const MODES = new Set(['coopHard', 'coopHell', 'arena']);
      const modes = rec.modes;
      if (!Array.isArray(modes) || modes.length === 0) {
        push(`規則 27(e): data/rift-shop.json 的 ${id} 的 modes ${JSON.stringify(modes)} 必須是非空陣列`);
      } else {
        const seenModes = new Set<string>();
        for (const m of modes) {
          if (typeof m !== 'string' || !MODES.has(m)) {
            push(`規則 27(e): data/rift-shop.json 的 ${id} 的 modes 含不合法值 ${JSON.stringify(m)}，只能是 coopHard／coopHell／arena`);
          } else if (seenModes.has(m)) {
            push(`規則 27(e): data/rift-shop.json 的 ${id} 的 modes 重複出現 ${JSON.stringify(m)}`);
          }
          if (typeof m === 'string') seenModes.add(m);
        }
      }
      if (rec.mutation !== undefined) {
        const m = rec.mutation;
        if (typeof m !== 'number' || !Number.isInteger(m) || m === 0) {
          push(`規則 27(e): data/rift-shop.json 的 ${id} 的 mutation ${JSON.stringify(m)} 必須是非 0 整數`);
        }
      }
      let numsOk = true;
      const cost = rec.cost;
      if (typeof cost !== 'number' || !Number.isInteger(cost) || cost < 0) {
        push(`規則 27(e): data/rift-shop.json 的 ${id} 的 cost ${JSON.stringify(cost)} 必須是正整數或 0（非負整數）`);
        numsOk = false;
      }
      const weightVal = rec.weight;
      if (typeof weightVal !== 'number' || !Number.isInteger(weightVal) || weightVal <= 0) {
        push(`規則 27(e): data/rift-shop.json 的 ${id} 的 weight ${JSON.stringify(weightVal)} 必須是正整數`);
        numsOk = false;
      }
      if (!numsOk) continue;
      if (cost === 0 && rec.mutation === undefined) {
        push(`規則 27(e): data/rift-shop.json 的 ${id} 的 cost 為 0，必須有非 0 整數 mutation`);
      }

      // (i) 同一階級內的 weight 必須一致（客戶端是一般 30／稀有 20／傳說 10）。
      const weight = rec.weight as number;
      const seen = weightByGrade.get(grade);
      if (seen === undefined) weightByGrade.set(grade, { weight, id });
      else if (seen.weight !== weight) {
        push(`規則 27(i): data/rift-shop.json 的 ${id} 是「${grade}」階級卻是權重 ${weight}，同階級的 ${seen.id} 是 ${seen.weight}——階級與出現權重的對應關係崩了，/rift-shop 的分組前提就不成立`);
      }
    }

    // (j) 同名的多筆＝同一個效果的多個檔位，階級必須互異。
    const gradesByName = new Map<string, Map<string, string>>();
    for (const rec of scan.records) {
      const name = rec.name as string;
      const grade = rec.grade as string;
      const byGrade = gradesByName.get(name) ?? new Map<string, string>();
      const first = byGrade.get(grade);
      if (first !== undefined) {
        push(`規則 27(j): data/rift-shop.json 的 ${first} 與 ${rec.id as string} 同名「${name}」又同是「${grade}」階級——同名的多筆是同一個效果的不同檔位，階級必須互異`);
      } else byGrade.set(grade, rec.id as string);
      gradesByName.set(name, byGrade);
    }
  }

  // 規則 28：骰子樹局外加成的語意表（`data/offgame-effects.json`，/board 數值卡片用）。
  //
  // 這份表的數字抄自客戶端表、語意（改哪一列、怎麼疊）是依逆向結果人工標的，而 /board 讀它時沒有
  // 任何執行期檢查。會安靜出錯的寫壞法：
  //
  // 1. **漏一顆節點**（遊戲改版新增符文／被動）→ 那顆的加成永遠不算，卡片上跟「它本來就沒加成」
  //    一模一樣。所以這條是**雙向**的：每一顆骰子符文／玩家被動都要有一筆，沒影響的也要寫
  //    `target: "none"` 並說理由（跟 dice_stats_diff 那支比對腳本「一邊沒值就當通過」漏報 30 項同一個教訓）。
  // 2. **數字抄錯或改版沒跟上** → 拿節點描述裡的「基礎(+每級)」對 value／rankAdd（parseGrowth，跟規則 17
  //    同一支解析器）；描述與表只要有一邊改了另一邊沒改就紅。比絕對值：正本把負值成長正規化成正數。
  // 3. **列名打錯**（statAdd 的 label 對不到 dice-stats.json 的列）→ 那個加成安靜消失。
  // 4. **target／scope 打錯** → 整筆被計算層跳過。
  const rawOffgame = opts.offgameEffects;
  if (rawOffgame === null) {
    warn('規則 28: 沒有提供 data/offgame-effects.json，局外加成語意表未檢查');
  } else if (!isPlainObject(rawOffgame)) {
    push('規則 28: data/offgame-effects.json 的最外層必須是物件（含 note／source／effects 三個欄位）');
  } else {
    const TOP_28 = ['note', 'source', 'effects'];
    for (const key of Object.keys(rawOffgame)) {
      if (!TOP_28.includes(key)) {
        push(`規則 28: data/offgame-effects.json 有未知的最外層欄位 ${JSON.stringify(key)}，合法欄位只有 ${TOP_28.join('／')}`);
      }
    }
    const effects = rawOffgame['effects'];
    if (!isPlainObject(effects)) {
      push('規則 28: data/offgame-effects.json 的 effects 必須是以節點 id 為鍵的物件');
    } else {
      const byId28 = new Map(withText.map(n => [n.id, n]));
      const diceTable = isPlainObject(opts.diceStats) ? opts.diceStats : {};
      const labelsOf = (diceId: string): string[] => {
        const entry = diceTable[byId28.get(diceId)?.gameId ?? ''];
        const stats = isPlainObject(entry) && Array.isArray(entry['stats']) ? entry['stats'] : [];
        return stats.flatMap(s => (isPlainObject(s) && typeof s['label'] === 'string' ? [s['label']] : []));
      };
      const KNOWN_28 = [
        'kind', 'target', 'scope', 'value', 'rankAdd', 'value2', 'rankAdd2', 'maxLevel',
        'label', 'sign', 'int', 'min', 'setBase', 'template', 'reason',
      ];
      const ROW_ONLY = ['label', 'sign', 'int', 'min', 'setBase'];
      const branches = Object.keys(BRANCH_ZH);
      const at = (id: string) => `規則 28: data/offgame-effects.json 的 ${id}`;
      const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
      /**
       * 從符文往上一層一層找，第一層出現的骰子（同層不只一顆時全部回傳）。符文的 scope 必須是這一層
       * 裡的那顆：只要求「是祖先」的話，指到同一條鏈上更上游的骰子照樣會過，而那正是最容易犯的錯。
       * `parents` 是規則 6 從整份幾何建出來的，跟站台同一張圖。
       */
      const nearestDice = (id: string): string[] => {
        const seen = new Set([id]);
        let layer = [id];
        while (layer.length > 0) {
          const next: string[] = [];
          for (const cur of layer) {
            for (const p of parents.get(cur) ?? []) {
              if (!seen.has(p)) { seen.add(p); next.push(p); }
            }
          }
          const dice = next.filter(p => byId28.get(p)?.typeZh === '骰子');
          if (dice.length > 0) return dice.sort();
          layer = next;
        }
        return [];
      };

      for (const n of withText) {
        if ((n.typeZh === '骰子符文' || n.typeZh === '玩家被動') && !(n.id in effects)) {
          push(`規則 28: ${n.id}（${n.name}）是${n.typeZh}，但 data/offgame-effects.json 沒有它——沒有影響也要寫一筆 target "none" 並附 reason`);
        }
      }

      for (const [id, raw] of Object.entries(effects)) {
        const node = byId28.get(id);
        if (!node) {
          // 規則 19／規則 1 的地盤不重複報（同規則 26）。
          if (textIds.has(id) !== geomIds.has(id) || structurallyBad.has(id)) continue;
          push(`${at(id)} 不是（或已不是）節點 id，這筆是孤兒`);
          continue;
        }
        if (node.typeZh !== '骰子符文' && node.typeZh !== '玩家被動') {
          push(`${at(id)} 是${node.typeZh}，這份表只收骰子符文與玩家被動`);
          continue;
        }
        if (!isPlainObject(raw)) {
          push(`${at(id)} 必須是物件`);
          continue;
        }
        for (const key of Object.keys(raw)) {
          if (!KNOWN_28.includes(key)) push(`${at(id)} 有未知欄位 ${JSON.stringify(key)}`);
        }
        if (typeof raw['kind'] !== 'string' || raw['kind'] === '') push(`${at(id)} 的 kind 必須是非空字串（客戶端 Kind，追溯用）`);
        const target = raw['target'];
        if (typeof target !== 'string' || !(OFFGAME_TARGETS as readonly string[]).includes(target)) {
          push(`${at(id)} 的 target ${JSON.stringify(target)} 不在詞彙內（${OFFGAME_TARGETS.join('／')}）`);
          continue;
        }

        const scope = raw['scope'];
        let scopeDice: string | null = null;
        /** scope 的問題已經有人說過（判成不合法，或讓路給規則 19／1）：下面列目標那條不再重複報同一個成因。 */
        let scopeSettled = false;
        if (typeof scope === 'string' && scope.startsWith('dice:')) {
          const refId = scope.slice('dice:'.length);
          if (byId28.get(refId)?.typeZh === '骰子') {
            scopeDice = refId;
          } else if (textIds.has(refId) !== geomIds.has(refId) || structurallyBad.has(refId)) {
            // 規則 19／規則 1 的地盤不重複報（同上面孤兒 id 那條）：refId 只在文案或只在幾何裡出現、
            // 或它在 nodes.json 的那一筆結構壞掉（因此不在 withText 裡），都是那兩條規則要說的事，
            // 這裡再報一次只是同一個成因的第二種話術。
            scopeSettled = true;
          } else {
            push(`${at(id)} 的 scope ${JSON.stringify(scope)} 不合法（all／faction:<分支>／dice:<骰子節點 id>）`);
            scopeSettled = true;
          }
        } else if (!(scope === 'all' || (typeof scope === 'string' && scope.startsWith('faction:') && branches.includes(scope.slice('faction:'.length))))) {
          push(`${at(id)} 的 scope ${JSON.stringify(scope)} 不合法（all／faction:<分支>／dice:<骰子節點 id>）`);
          scopeSettled = true;
        }
        if (node.typeZh === '骰子符文' && scopeDice !== null) {
          const nearest = nearestDice(id);
          if (!nearest.includes(scopeDice)) {
            push(`${at(id)} 的 scope ${JSON.stringify(scope)} 不是這顆符文最近的骰子祖先（${nearest.length > 0 ? nearest.map(d => `dice:${d}`).join('／') : '找不到任何骰子祖先'}）`);
          }
        }
        // 反方向：玩家被動是共通節點，影響的是全部或一整個系別；`dice:<id>` 的單顆加成是符文的事。放行的話
        // 從隔壁符文複製貼上的 scope 會把一個被動加成算到一顆無關的骰子上，而上面那條只管符文。
        if (node.typeZh === '玩家被動' && scopeDice !== null) {
          push(`${at(id)} 是玩家被動，scope 只能是 all 或 faction:<分支>，不能是 ${JSON.stringify(scope)}（單顆骰子的加成是符文的事）`);
          scopeSettled = true;
        }
        if (node.typeZh === '骰子符文' && scopeDice === null && typeof scope === 'string' && (scope === 'all' || scope.startsWith('faction:'))) {
          push(`${at(id)} 是骰子符文，scope 必須是 dice:<骰子節點 id>`);
          scopeSettled = true;
        }

        for (const k of ['value', 'rankAdd']) if (!finite(raw[k])) push(`${at(id)} 的 ${k} 必須是有限數`);
        if ((raw['value2'] === undefined) !== (raw['rankAdd2'] === undefined)) {
          push(`${at(id)} 的 value2 與 rankAdd2 要嘛都有、要嘛都沒有`);
        }
        for (const k of ['value2', 'rankAdd2', 'min', 'setBase']) {
          if (raw[k] !== undefined && !finite(raw[k])) push(`${at(id)} 的 ${k} 必須是有限數`);
        }
        if (raw['maxLevel'] !== node.maxLevel) {
          push(`${at(id)} 的 maxLevel ${JSON.stringify(raw['maxLevel'])} 與 nodes.json 的 ${node.maxLevel} 不一致`);
        }

        // 等級會成長的那一筆：跟描述的「基礎(+每級)」對。成長寫在 Value2 的符文（尖刺+3、魔彈+3）對 value2。
        if (node.maxLevel > 1 && finite(raw['value']) && finite(raw['rankAdd'])) {
          const second = raw['rankAdd'] === 0 && finite(raw['rankAdd2']) && raw['rankAdd2'] !== 0;
          const [wb, wp] = second
            ? [raw['value2'] as number, raw['rankAdd2'] as number]
            : [raw['value'] as number, raw['rankAdd'] as number];
          // ⚠️ 格式壞掉（拋例外）讓規則 9 說話；`{n}` 佔位符是「上游還沒填值」，跟規則 17
          // 同一個理由不能在這裡報錯——否則上游同步一放回佔位符，這條規則就會用「描述對不起來」
          // 這句錯誤的診斷把 PR 擋死，跟規則 9「只警告、不擋 PR」的政策互相矛盾。
          let g: Growth | null = null;
          let skip28 = false;
          try {
            const parsed = parseGrowth(node.description);
            if (parsed.dataIssue === 'placeholder') skip28 = true;
            else g = parsed.growth;
          } catch { skip28 = true; /* 規則 9 會說話 */ }
          if (!skip28) {
            if (!g) {
              push(`${at(id)} 等級會成長，但描述裡找不到「基礎(+每級)」可以對照：${node.description}`);
            } else if (round2(Math.abs(g.base)) !== round2(Math.abs(wb)) || round2(Math.abs(g.perLevel)) !== round2(Math.abs(wp))) {
              push(`${at(id)} 的 ${second ? 'value2／rankAdd2' : 'value／rankAdd'} 是 ${wb}／${wp}，描述寫的是 ${g.base}(+${g.perLevel})`);
            }
          }
        }

        if ((ROW_TARGETS as readonly string[]).includes(target)) {
          const label = raw['label'];
          if (typeof label !== 'string' || label === '') push(`${at(id)} 是 ${target}，必須有 label`);
          else if (scopeDice !== null && !labelsOf(scopeDice).includes(label)) {
            push(`${at(id)} 的 label「${label}」不是骰子 ${scopeDice} 在 dice-stats.json 的列`);
          }
          // label 只對得到「一顆」骰子的列：scope 是 all／faction 時上面那條整個沉默，label 打錯也驗不到，
          // 而計算層會拿它去對範圍內每一顆骰子的列名（對不到的安靜跳過）。
          if (scopeDice === null && !scopeSettled) {
            push(`${at(id)} 是 ${target}，scope 必須是 dice:<骰子節點 id>（label 要對得到那顆骰子的列）`);
          }
          if (target === 'statSet' && !finite(raw['setBase'])) push(`${at(id)} 是 statSet，必須有 setBase`);
        } else {
          for (const k of ROW_ONLY) {
            if (raw[k] !== undefined) push(`${at(id)} 的 ${k} 只給 statAdd／statSet／statMul 用，${target} 不該有`);
          }
        }
        if (raw['sign'] !== undefined && raw['sign'] !== -1) push(`${at(id)} 的 sign 只能是 -1（不寫＝加）`);
        if (raw['int'] !== undefined && raw['int'] !== true) push(`${at(id)} 的 int 只能是 true（不寫＝不取整）`);

        const needsReason = target === 'none' || target === 'conditional';
        if (needsReason && (typeof raw['reason'] !== 'string' || raw['reason'] === '')) {
          push(`${at(id)} 是 ${target}，必須寫 reason 說明為什麼不算進卡片`);
        }
        if (!needsReason && raw['reason'] !== undefined) push(`${at(id)} 的 reason 只給 none／conditional 用`);

        const tpl = raw['template'];
        if (target === 'mechanic' && node.maxLevel > 1 && (typeof tpl !== 'string' || tpl === '')) {
          push(`${at(id)} 是等級會成長的 mechanic，必須有 template（等級不會變的才直接用描述）`);
        }
        if (tpl !== undefined) {
          if (target !== 'mechanic') {
            push(`${at(id)} 的 template 只給 mechanic 用`);
          } else if (typeof tpl === 'string') {
            for (const ph of tpl.match(/\{[^}]*\}/g) ?? []) {
              if (ph !== '{V}' && ph !== '{V2}') push(`${at(id)} 的 template 有未知的佔位 ${ph}（只認 {V}／{V2}）`);
              if (ph === '{V2}' && raw['value2'] === undefined) push(`${at(id)} 的 template 用了 {V2}，但這筆沒有 value2`);
            }
          }
        }
      }
    }
  }

  // 檔期 `{ begin, finish, tz }` 的形狀（規則 29(e) 的活動與規則 34 的賽季共用）。
  // `nullable`：活動查不到檔期可以寫 `null`（呼叫端自己放行），賽季不行——錯誤訊息要跟著說對。
  const checkPeriod = (period: unknown, rule: string, at: string, nullable: boolean): void => {
    if (!isPlainObject(period)) {
      push(`${rule}: ${at}的 period 必須是 ${nullable ? 'null 或 ' : ''}{ begin, finish, tz }`);
      return;
    }
    const stamps: Record<string, string> = {};
    for (const key of ['begin', 'finish']) {
      const v = period[key];
      const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})(?: ([01]\d|2[0-3]):([0-5]\d))?$/.exec(v) : null;
      if (!m || !isCalendarDate(m[1]!)) {
        push(`${rule}: ${at}的 period.${key} ${JSON.stringify(v)} 必須是 YYYY-MM-DD 或 YYYY-MM-DD HH:MM 的真實日期`);
        continue;
      }
      // 只寫日期的那一端補成當天的頭或尾再比：begin「09-30」＝當天開始、finish「09-30」＝當天結束。
      stamps[key] = m[2] ? (v as string) : `${m[1]} ${key === 'begin' ? '00:00' : '23:59'}`;
    }
    if (stamps['begin'] && stamps['finish'] && stamps['begin'] > stamps['finish']) {
      push(`${rule}: ${at}的 period 開始 ${JSON.stringify(period['begin'])} 晚於結束 ${JSON.stringify(period['finish'])}`);
    }
    // 時區必填：畫面把它跟時間印在一起，少了它讀者會用自己的時區讀「23:59」。
    const tz = period['tz'];
    if (typeof tz !== 'string' || !/^UTC(?:\+(?:\d|1[0-4])|-(?:[1-9]|1[0-2]))(?::(?:30|45))?$/.test(tz)) {
      push(`${rule}: ${at}的 period.tz ${JSON.stringify(tz)} 必須是 UTC+9／UTC+5:30 這種寫法（檔期是哪個時區量的）`);
    }
    for (const key of Object.keys(period)) {
      if (!['begin', 'finish', 'tz'].includes(key)) push(`${rule}: ${at}的 period 有未知欄位 ${JSON.stringify(key)}`);
    }
  };

  // 規則 29：期間限定活動（`data/events.json`，/events）。
  //
  // 這份資料的形狀跟規則 24／25／27 那族完全不同（沒有 icon 檔、沒有 id ↔ 圖的對應），所以不走
  // `checkIconedRecordList()`。它的內容是**通用表格**（`sections[].columns` ＋ `rows`），版面
  // 對每一欄的語意一無所知——這正是規則 29 存在的理由：版面不會為了「這一欄應該是什麼」說話。
  //
  // 四種會安靜出錯的寫壞法：
  // 1. **某一列少一格或多一格** → Astro 的 `rows.map` 照畫，那一列的欄位跟表頭錯開（或少一格），
  //    畫面上是一張看起來很正常、但數字對錯欄的表。
  // 2. **`icon` 寫一個沒登記的種類** → `eventIcon()` 在建置期丟（那是刻意的），但只有真的建置
  //    才看得到；驗證階段先擋下來，錯誤訊息才指得出是第幾筆第幾列。
  // 3. **`period` 亂填** → 不是每場活動的客戶端表都有日期（見 `GameEvent.period` 的說明），
  //    一個猜來的檔期在畫面上跟查證過的日期長得一模一樣。所以它只能是 null 或兩個真的日期
  //    （`YYYY-MM-DD`，可帶 ` HH:MM`），而且開始不晚於結束——`"未知"`、`"?"` 都不是日期。
  // 4. **`version` 寫成 `1.1` 或 `v1.1.2`** → 那個字串會直接印在活動卡片的徽章上。
  //
  // ⚠️ **沒有 `notes` 欄位**（Yuki 2026-09-21 拿掉）：資料出處與上游矛盾的註記是維護者資訊，
  // 留在產生腳本與 CLAUDE.md，畫面上只印查得到的事實。未知欄位那條會擋下把它加回來。
  if (opts.events === null) {
    warn('規則 29: 沒有提供 data/events.json，期間限定活動未檢查');
  } else if (!Array.isArray(opts.events)) {
    push('規則 29(a): data/events.json 的最外層必須是陣列');
  } else if (opts.events.length === 0) {
    push('規則 29(a): data/events.json 是空陣列');
  } else {
    const KNOWN_29 = ['id', 'name', 'version', 'period', 'screenshots', 'summary', 'currencies', 'sections'];
    // 截圖目錄只讀一次。
    //
    // ⚠️ **讀不到就是錯，不是「跳過這條檢查」**（/code-review 2026-09-21 抓到）：原本這裡
    // 吞掉例外、把 shotFiles 設成 null，於是目錄被改名或漏提交時整條 29(j) 安靜地變成
    // no-op——每一張截圖都是破圖，而 validate 全綠。判準跟 `checkHashNamedIconDir()` 對圖示
    // 目錄的一樣：目錄讀不到是「有這份資料、但它壞了」。
    // 只有「沒有任何活動宣告 screenshots」時才允許目錄不存在——那時它本來就不該有東西。
    let shotFiles: string[] | null = null;
    let shotDirError: string | null = null;
    try {
      shotFiles = readdirSync(opts.eventShotsDir);
    } catch (e) {
      shotDirError = (e as Error).message;
    }
    const usedShots = new Set<string>();
    const seenEventIds = new Map<string, number>();
    const iconKinds = new Set(EVENT_ICON_KINDS);

    for (let i = 0; i < opts.events.length; i++) {
      const raw: unknown = opts.events[i];
      // 訊息一律指得出「第幾筆」——同 checkIconedRecordList，這份檔案也沒有鍵。
      const at = `data/events.json 第 ${i + 1} 筆`;
      if (!isPlainObject(raw)) { push(`規則 29(b): ${at}必須是物件`); continue; }
      for (const key of Object.keys(raw)) {
        if (!KNOWN_29.includes(key)) push(`規則 29(b): ${at}有未知欄位 ${JSON.stringify(key)}，合法欄位只有 ${KNOWN_29.join('／')}`);
      }
      for (const key of ['id', 'name', 'version', 'summary']) {
        const v = raw[key];
        if (typeof v !== 'string' || v === '') push(`規則 29(b): ${at}的 ${key} 必須是非空字串`);
      }

      const id = raw['id'];
      if (typeof id === 'string' && id !== '') {
        // id 同時是頁面上的錨點（`#chuseok-2026`），所以格式綁死——中文或空白進到 id 會變成
        // 一個連不上的錨點，而畫面上完全看不出來。
        if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
          push(`規則 29(c): ${at}的 id ${JSON.stringify(id)} 不合法（小寫英數與連字號，且不以連字號開頭；它是頁面錨點）`);
        }
        const prev = seenEventIds.get(id);
        if (prev !== undefined) {
          push(`規則 29(c): data/events.json 第 ${prev + 1} 筆與第 ${i + 1} 筆的 id 都是 ${JSON.stringify(id)}，錨點會撞號`);
        } else {
          seenEventIds.set(id, i);
        }
      }

      const version = raw['version'];
      if (typeof version === 'string' && !/^\d+\.\d+\.\d+$/.test(version)) {
        push(`規則 29(d): ${at}的 version ${JSON.stringify(version)} 不是 x.y.z（它直接印在活動卡片的徽章上）`);
      }

      // period：日期查不到（表裡沒有、也沒實測）就寫成 null，不是空字串、不是 "未知"。
      const period = raw['period'];
      if (period !== null && period !== undefined) {
        checkPeriod(period, '規則 29(e)', at, true);
      }

      const currencies = raw['currencies'];
      if (!Array.isArray(currencies) || currencies.length === 0) {
        push(`規則 29(f): ${at}的 currencies 必須是非空陣列`);
      } else {
        for (let c = 0; c < currencies.length; c++) {
          const cur: unknown = currencies[c];
          const atc = `${at}的 currencies 第 ${c + 1} 筆`;
          if (!isPlainObject(cur)) { push(`規則 29(f): ${atc}必須是物件`); continue; }
          for (const key of Object.keys(cur)) {
            if (!['kind', 'name', 'note'].includes(key)) push(`規則 29(f): ${atc}有未知欄位 ${JSON.stringify(key)}`);
          }
          for (const key of ['name', 'note']) {
            const v = cur[key];
            if (typeof v !== 'string' || v === '') push(`規則 29(f): ${atc}的 ${key} 必須是非空字串`);
          }
          const kind = cur['kind'];
          if (typeof kind !== 'string' || !iconKinds.has(kind)) {
            push(`規則 29(f): ${atc}的 kind ${JSON.stringify(kind)} 沒有登記過圖（合法值：${EVENT_ICON_KINDS.join('／')}）`);
          }
        }
      }

      // (j) 遊戲內截圖。它是**內容**不是裝飾（caption 同時當 alt），而且是這一頁唯一一條
      // 「檔案在不在」的檢查——檔名打錯在畫面上是一張破圖，HTML 本身完全合法。
      const shots = raw['screenshots'];
      if (shots !== undefined) {
        if (!Array.isArray(shots) || shots.length === 0) {
          push(`規則 29(j): ${at}的 screenshots 是選填，但只要出現就必須是非空陣列（沒有截圖請整個欄位省略）`);
        } else {
          for (let k = 0; k < shots.length; k++) {
            const shot: unknown = shots[k];
            const atk = `${at}的第 ${k + 1} 張截圖`;
            if (!isPlainObject(shot)) { push(`規則 29(j): ${atk}必須是物件`); continue; }
            for (const key of Object.keys(shot)) {
              if (!['file', 'caption', 'width', 'height'].includes(key)) push(`規則 29(j): ${atk}有未知欄位 ${JSON.stringify(key)}`);
            }
            // 尺寸是 `<img width/height>` 的來源：缺了就沒有佔位、寫成 0 或負數會讓瀏覽器
            // 算出一個荒謬的長寬比。產生腳本從檔案讀，這裡只擋「不是正整數」。
            for (const key of ['width', 'height']) {
              const v = shot[key];
              if (!Number.isInteger(v) || (v as number) <= 0) {
                push(`規則 29(j): ${atk}的 ${key} ${JSON.stringify(v)} 必須是正整數（圖檔的實際尺寸，由產生腳本寫入）`);
              }
            }
            const caption = shot['caption'];
            if (typeof caption !== 'string' || caption === '') {
              // caption 同時是 alt：空的 alt 等於這張圖對螢幕閱讀器完全不存在，而它是內容。
              push(`規則 29(j): ${atk}的 caption 必須是非空字串（它同時是圖說與 alt）`);
            }
            const file = shot['file'];
            if (typeof file !== 'string' || !/^[a-z0-9][a-z0-9.-]*\.webp$/.test(file)) {
              push(`規則 29(j): ${atk}的 file ${JSON.stringify(file)} 不合法（小寫英數、連字號與點，不以點或連字號開頭、副檔名 .webp——它直接接在網址 /events/ 後面，而中繼資料檢查只認得 WebP）`);
              continue;
            }
            usedShots.add(file);
            if (shotFiles === null) {
              push(`規則 29(j): ${atk}指向 ${opts.eventShotsDir}/${file}，但讀不到 ${opts.eventShotsDir}（${shotDirError}）`);
            } else if (!shotFiles.includes(file)) {
              push(`規則 29(j): ${atk}指向 ${opts.eventShotsDir}/${file}，那個檔不存在`);
            } else {
              // 手機截圖會帶 EXIF（系統建置號、拍攝時間），公開站上不必要；ICC 要留（Display P3，拿掉會偏色）。
              let meta: string[] = [];
              try {
                meta = webpMetadataChunks(readFileSync(join(opts.eventShotsDir, file)));
              } catch (e) {
                push(`規則 29(j): ${atk}的 ${file} 讀不到（${(e as Error).message}）`);
              }
              if (meta.length > 0) {
                push(`規則 29(j): ${atk}的 ${file} 帶著 ${meta.join('／')} 中繼資料，請拿掉再提交（ICC 留著；\`exiftool -EXIF:all= -XMP:all=\`）`);
              }
            }
          }
        }
      }

      const sections = raw['sections'];
      if (!Array.isArray(sections) || sections.length === 0) {
        push(`規則 29(g): ${at}的 sections 必須是非空陣列`);
        continue;
      }
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const sec: unknown = sections[sIdx];
        const ats = `${at}的第 ${sIdx + 1} 段`;
        if (!isPlainObject(sec)) { push(`規則 29(g): ${ats}必須是物件`); continue; }
        for (const key of Object.keys(sec)) {
          if (!['title', 'note', 'columns', 'rows'].includes(key)) push(`規則 29(g): ${ats}有未知欄位 ${JSON.stringify(key)}`);
        }
        if (typeof sec['title'] !== 'string' || sec['title'] === '') push(`規則 29(g): ${ats}的 title 必須是非空字串`);
        if (sec['note'] !== undefined && (typeof sec['note'] !== 'string' || sec['note'] === '')) {
          // 同規則 24 的 optionalText：選填欄位寫成空字串或 null 時，版面的 `{note && …}` 會安靜地
          // 少印一段，而資料檔看起來「有寫」。
          push(`規則 29(g): ${ats}的 note 是選填，但只要出現就必須是非空字串`);
        }
        const columns = sec['columns'];
        if (!Array.isArray(columns) || columns.length === 0) {
          push(`規則 29(g): ${ats}的 columns 必須是非空陣列`);
          continue;
        }
        for (let c = 0; c < columns.length; c++) {
          if (typeof columns[c] !== 'string' || columns[c] === '') push(`規則 29(g): ${ats}的第 ${c + 1} 個欄名必須是非空字串`);
        }
        const rows = sec['rows'];
        if (!Array.isArray(rows) || rows.length === 0) {
          push(`規則 29(g): ${ats}的 rows 必須是非空陣列`);
          continue;
        }
        for (let r = 0; r < rows.length; r++) {
          const row: unknown = rows[r];
          const atr = `${ats}的第 ${r + 1} 列`;
          if (!Array.isArray(row)) { push(`規則 29(h): ${atr}必須是陣列`); continue; }
          if (row.length !== columns.length) {
            push(`規則 29(h): ${atr}有 ${row.length} 格，表頭有 ${columns.length} 欄——格數對不上，畫面上會是一張欄位錯開的表`);
            continue;
          }
          for (let c = 0; c < row.length; c++) {
            const cell: unknown = row[c];
            const atcell = `${atr}第 ${c + 1} 格`;
            if (typeof cell === 'string') {
              if (cell === '') push(`規則 29(i): ${atcell}是空字串（沒有值請寫「—」）`);
              continue;
            }
            if (!isPlainObject(cell)) { push(`規則 29(i): ${atcell}必須是字串或 { icon, text }`); continue; }
            for (const key of Object.keys(cell)) {
              if (key !== 'icon' && key !== 'text') push(`規則 29(i): ${atcell}有未知欄位 ${JSON.stringify(key)}`);
            }
            const icon = cell['icon'];
            if (typeof icon !== 'string' || !iconKinds.has(icon)) {
              push(`規則 29(i): ${atcell}的 icon ${JSON.stringify(icon)} 沒有登記過圖（合法值：${EVENT_ICON_KINDS.join('／')}）`);
            }
            if (typeof cell['text'] !== 'string' || cell['text'] === '') push(`規則 29(i): ${atcell}的 text 必須是非空字串`);
          }
        }
      }
    }

    // 孤兒截圖只警告，不擋 PR——那只是 repo 裡多一個沒人引用的檔，擋下來會連「換圖忘了刪舊檔」
    // 一起擋（同規則 7(d) 對圖示目錄的判準）。
    if (shotFiles !== null) {
      for (const f of shotFiles) {
        if (!usedShots.has(f)) warn(`規則 29(j): ${opts.eventShotsDir}/${f} 沒有任何活動引用到`);
      }
    }
  }

  // 規則 32：神器（`data/relics.json` ＋ `data/relic-icons/` ＋ `data/relic-levels.json`）。
  //
  // 圖示與文字欄位全部走 checkIconedRecordList()（同規則 25）。這一層只管這份資料自己的語意：
  // `/relic` 用 `values[k][等級-1]` 填 `effect` 的 `{k}`、用 `relic-levels.json` 的陣列畫花費表與
  // 收藏等級表，而那些都是陣列索引——長度對不上時頁面不會壞，只會印出 `undefined` 或少一列。
  if (opts.relics === null) {
    warn('規則 32: 沒有提供 data/relics.json，神器未檢查');
  } else {
    const scan = checkIconedRecordList(opts.relics, {
      rule: '規則 32',
      file: 'data/relics.json',
      iconsDir: opts.relicIconsDir,
      idPattern: /^[1-9]\d*$/,
      knownKeys: ['id', 'name', 'effect', 'values', 'valueLabels', 'gameId', 'icon'],
      requiredText: ['id', 'name', 'effect', 'gameId'],
      markupKeys: ['effect'],
      whitelist,
    });
    scan.errors.forEach(push);
    scan.warnings.forEach(warn);

    const isNumbers = (v: unknown): v is number[] =>
      Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number' && Number.isFinite(x));

    const lv = opts.relicLevels as Record<string, unknown> | null;
    const levelsOk = lv !== null && typeof lv === 'object' && !Array.isArray(lv);
    if (!levelsOk) {
      push('規則 32(l): data/relic-levels.json 必須是物件（升級花費與收藏等級）');
    } else {
      for (const key of ['unlockKills', 'critStep']) {
        if (!Number.isInteger(lv[key]) || (lv[key] as number) <= 0) {
          push(`規則 32(l): data/relic-levels.json 的 ${key} ${JSON.stringify(lv[key])} 必須是正整數`);
        }
      }
      for (const key of ['pieces', 'gold', 'critDamage']) {
        if (!isNumbers(lv[key])) push(`規則 32(l): data/relic-levels.json 的 ${key} 必須是非空的數字陣列`);
      }
      // 花費是「升到第 i+1 級」的量：第 0 格（1 級）一定是 0（`costRows()` 從第 2 級起列，不是 0 的話那筆
      // 花費會從表格與累計裡一起消失），其餘是非負整數；至少要有兩級，頁面才有「升滿要多少」可印。
      for (const key of ['pieces', 'gold']) {
        const list = lv[key];
        if (!isNumbers(list)) continue;
        if (list.length < 2 || list[0] !== 0 || !list.every(x => Number.isInteger(x) && x >= 0)) {
          push(`規則 32(l): data/relic-levels.json 的 ${key} 必須至少兩級、第 1 級是 0、其餘是非負整數`);
        }
      }
      if (isNumbers(lv.pieces) && isNumbers(lv.gold) && lv.pieces.length !== lv.gold.length) {
        push(`規則 32(l): data/relic-levels.json 的 pieces（${lv.pieces.length} 級）與 gold（${lv.gold.length} 級）長度不一致`);
      }
      const KNOWN = ['unlockKills', 'pieces', 'gold', 'critStep', 'critDamage'];
      for (const key of Object.keys(lv)) {
        if (!KNOWN.includes(key)) push(`規則 32(l): data/relic-levels.json 有未知欄位 ${JSON.stringify(key)}`);
      }
    }
    const maxRank = levelsOk && isNumbers(lv.pieces) ? lv.pieces.length : null;

    // (p) 兩份檔要對得起來：`/relic` 的「總等級上限」是 神器數 × 等級上限，收藏等級表則是
    // critDamage 的段數 × critStep——加了一種神器卻沒重產 relic-levels.json 時，頁面會說上限 620 而表只到 600。
    if (maxRank !== null && levelsOk && isNumbers(lv.critDamage) && Number.isInteger(lv.critStep)) {
      const covered = lv.critDamage.length * (lv.critStep as number);
      const total = scan.records.length * maxRank;
      if (covered !== total) {
        push(`規則 32(p): 收藏等級表蓋到總等級 ${covered}（${lv.critDamage.length} 段 × ${lv.critStep as number}），但 ${scan.records.length} 種神器 × ${maxRank} 級 ＝ ${total}——data/relics.json 與 data/relic-levels.json 要一起重產`);
      }
    }

    for (const rec of scan.records) {
      const id = rec.id as string;
      const values = rec.values;
      if (!Array.isArray(values) || values.length === 0 || !values.every(isNumbers)) {
        push(`規則 32(e): data/relics.json 的 ${id} 的 values 必須是非空的「數字陣列的陣列」`);
        continue;
      }
      for (const [k, list] of (values as number[][]).entries()) {
        if (maxRank !== null && list.length !== maxRank) {
          push(`規則 32(m): data/relics.json 的 ${id} 的 values[${k}] 有 ${list.length} 級，但 data/relic-levels.json 的花費表是 ${maxRank} 級`);
        }
      }
      // 多組數值時逐級表每一欄都要有自己的欄名（`/relic` 直接拿來當表頭）；只有一組時欄名固定是「數值」，
      // 寫了也沒人讀，所以不准寫——留著的話改成兩組時會以為欄名已經齊了。
      const labels = rec.valueLabels;
      const labelsOk = Array.isArray(labels) && labels.length === values.length && labels.every(x => typeof x === 'string' && x.trim() !== '') && new Set(labels).size === labels.length;
      if (values.length > 1 ? !labelsOk : labels !== undefined) {
        push(`規則 32(o): data/relics.json 的 ${id} 有 ${values.length} 組數值——兩組以上時 valueLabels 必須是同樣多個、互不相同的非空字串，只有一組時不寫`);
      }
      // 佔位與 values 要一一對上：多一個 `{1}` 會印出字面上的大括號，少一個則那一組數值沒人看得到。
      const used = [...new Set([...(rec.effect as string).matchAll(/\{(\d+)\}/g)].map(m => Number(m[1])))].sort((a, b) => a - b);
      const want = values.map((_, k) => k);
      if (used.join() !== want.join()) {
        push(`規則 32(n): data/relics.json 的 ${id} 的 effect 用到佔位 {${used.join('}{')}}，但 values 有 ${values.length} 組——兩邊要一一對上`);
      }
    }
  }

  // 規則 33：裂縫結晶的來源（`data/relic-crystal.json`：覺醒之甕＋神器通行證，`/relic`）。
  //
  // 不進 tree.json，這條是唯一防線。頁面把甕的門檻當「累計」印、把獎勵依種類加總成「全部領完」——
  // 門檻沒排好或種類拼錯時頁面不會壞，只會印出錯的累計或 `undefined ×3`。
  const unknownKeys = (obj: Record<string, unknown>, known: string[]): string[] => Object.keys(obj).filter(k => !known.includes(k));
  // `goods` 要先驗是字串：`["crystal"]` 當鍵查會被轉型成 "crystal" 而過關，頁面加總時用 `===` 比卻對不上。
  // `extra` 是這筆獎勵所在的物件另外允許的欄位（甕的一檔多一個 `points`）。
  const isReward = (v: unknown, extra: string[] = []): boolean =>
    isPlainObject(v) && typeof v['goods'] === 'string' && Object.hasOwn(RELIC_GOODS, v['goods'])
    && Number.isInteger(v['amount']) && (v['amount'] as number) > 0
    && unknownKeys(v, ['goods', 'amount', ...extra]).length === 0;
  if (opts.relicCrystal === null) {
    warn('規則 33: 沒有提供 data/relic-crystal.json，裂縫結晶的來源未檢查');
  } else if (!isPlainObject(opts.relicCrystal) || !isPlainObject(opts.relicCrystal['pot']) || !Array.isArray(opts.relicCrystal['pass'])) {
    push('規則 33(a): data/relic-crystal.json 必須是 { pot: {…}, pass: […] }');
  } else {
    const file = 'data/relic-crystal.json';
    const pot = opts.relicCrystal['pot'];
    const pass = opts.relicCrystal['pass'] as unknown[];
    for (const key of unknownKeys(opts.relicCrystal, ['pot', 'pass'])) push(`規則 33(a): ${file} 有未知欄位 ${JSON.stringify(key)}`);
    for (const key of unknownKeys(pot, ['tiers', 'repeatPoints', 'repeatReward'])) push(`規則 33(a): ${file} 的 pot 有未知欄位 ${JSON.stringify(key)}`);

    const tiers = pot['tiers'];
    if (!Array.isArray(tiers) || tiers.length === 0) {
      push(`規則 33(b): ${file} 的 pot.tiers 必須是非空陣列`);
    } else {
      let prev = 0;
      tiers.forEach((t: unknown, i) => {
        const at = `${file} 的 pot.tiers 第 ${i + 1} 檔`;
        if (!isPlainObject(t) || !isReward(t, ['points'])) {
          push(`規則 33(b): ${at}必須是 { points, goods, amount }（goods 是 ${Object.keys(RELIC_GOODS).join('／')}，amount 是正整數）`);
          return;
        }
        const points = t['points'];
        // 累計門檻：頁面照順序印、逐檔累加獎勵，沒有嚴格遞增的話「領到這一檔為止」就是錯的。
        if (!Number.isInteger(points) || (points as number) <= prev) {
          push(`規則 33(c): ${at}的 points ${JSON.stringify(points)} 必須是比上一檔（${prev}）大的整數——它是累計門檻`);
        } else {
          prev = points as number;
        }
      });
    }
    if (!Number.isInteger(pot['repeatPoints']) || (pot['repeatPoints'] as number) <= 0) {
      push(`規則 33(d): ${file} 的 pot.repeatPoints ${JSON.stringify(pot['repeatPoints'])} 必須是正整數`);
    }
    if (!isReward(pot['repeatReward'])) push(`規則 33(d): ${file} 的 pot.repeatReward 必須是 { goods, amount }`);

    if (pass.length === 0) push(`規則 33(e): ${file} 的 pass 必須是非空陣列`);
    const seenPass = new Set<unknown>();
    pass.forEach((row, i) => {
      const at = `${file} 的 pass 第 ${i + 1} 筆`;
      if (!isPlainObject(row)) {
        push(`規則 33(e): ${at}必須是物件`);
        return;
      }
      for (const key of unknownKeys(row, ['id', 'mission', 'free', 'paid'])) push(`規則 33(e): ${at}有未知欄位 ${JSON.stringify(key)}`);
      for (const key of ['id', 'mission']) {
        const v = row[key];
        if (typeof v !== 'string' || v.trim() === '' || /[{}<>]/.test(v)) {
          push(`規則 33(e): ${at}的 ${key} ${JSON.stringify(v)} 必須是非空字串，且不帶沒填值的佔位或標籤`);
        }
      }
      if (seenPass.has(row['id'])) push(`規則 33(e): ${at}的 id ${JSON.stringify(row['id'])} 撞號`);
      seenPass.add(row['id']);
      for (const key of ['free', 'paid']) {
        if (!isReward(row[key])) push(`規則 33(f): ${at}的 ${key} 必須是 { goods, amount }（goods 是 ${Object.keys(RELIC_GOODS).join('／')}，amount 是正整數）`);
      }
    });
  }

  // 規則 34：賽季（`data/seasons.json`，`/season`）。檔期的形狀跟活動共用 checkPeriod()；
  // 這裡多守「一季接一季」：頁面照陣列順序印，順序錯或兩季重疊時畫面上是一張自相矛盾的時間表。
  if (opts.seasons === null) {
    warn('規則 34: 沒有提供 data/seasons.json，賽季未檢查');
  } else if (!isPlainObject(opts.seasons) || !Array.isArray(opts.seasons['eras']) || opts.seasons['eras'].length === 0) {
    push('規則 34(a): data/seasons.json 必須是 { unlockKills, eras: [至少一季] }');
  } else {
    const file = 'data/seasons.json';
    for (const key of unknownKeys(opts.seasons, ['unlockKills', 'eras'])) push(`規則 34(a): ${file} 有未知欄位 ${JSON.stringify(key)}`);
    if (!Number.isInteger(opts.seasons['unlockKills']) || (opts.seasons['unlockKills'] as number) <= 0) {
      push(`規則 34(a): ${file} 的 unlockKills ${JSON.stringify(opts.seasons['unlockKills'])} 必須是正整數`);
    }
    const seenEra = new Set<unknown>();
    let prevFinish: string | null = null;
    let eraTz: string | null = null;
    (opts.seasons['eras'] as unknown[]).forEach((era, i) => {
      const at = `${file} 第 ${i + 1} 季`;
      if (!isPlainObject(era)) {
        push(`規則 34(b): ${at}必須是物件`);
        return;
      }
      for (const key of unknownKeys(era, ['id', 'name', 'period'])) push(`規則 34(b): ${at}有未知欄位 ${JSON.stringify(key)}`);
      if (typeof era['name'] !== 'string' || era['name'].trim() === '') push(`規則 34(b): ${at}的 name 必須是非空字串`);
      // id 直接變成表格列的錨點（`#s<id>`），所以只收正整數字串（同規則 32 的神器編號）。
      const id = era['id'];
      if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) {
        push(`規則 34(b): ${at}的 id ${JSON.stringify(id)} 必須是正整數字串（它是那一列的錨點）`);
      } else if (seenEra.has(id)) {
        push(`規則 34(b): ${at}的 id ${JSON.stringify(id)} 撞號`);
      } else {
        seenEra.add(id);
      }
      const before = errors.length;
      checkPeriod(era['period'], '規則 34(c)', at, false);
      if (errors.length !== before || !isPlainObject(era['period'])) return;
      // 兩端都要帶時刻才比得出先後（賽季是整點交接；只寫日期的話「同一天結束與開始」分不出重不重疊）。
      const { begin, finish, tz } = era['period'] as { begin: string; finish: string; tz: string };
      // 頁面只在表格下方印一次時區，(d) 也是直接拿牆上時間的字串比先後——兩者都假設各季同一個時區。
      if (eraTz !== null && tz !== eraTz) {
        push(`規則 34(e): ${at}的時區 ${tz} 跟前面的 ${eraTz} 不同——各季要換算成同一個時區`);
        return;
      }
      eraTz = tz;
      if (begin.length !== 16 || finish.length !== 16) {
        push(`規則 34(c): ${at}的 period 兩端都要寫到時刻（YYYY-MM-DD HH:MM）`);
        return;
      }
      if (prevFinish !== null && begin < prevFinish) {
        push(`規則 34(d): ${at}的開始 ${JSON.stringify(begin)} 早於上一季的結束 ${JSON.stringify(prevFinish)}——賽季要由舊到新、不重疊`);
      }
      prevFinish = finish;
    });
  }

  // 規則 35：譯文（`data/locales/<語言>/nodes.json`、`keywords.json`）。譯文只是顯示層：計算與解析一律吃繁中正本，
  // 所以這裡只擋「譯文指到不存在的東西」與「譯文本身壞掉」。**缺譯不在這裡報**（站台退回繁中，
  // 清單由 build-data 印）：寫成警告的話，繁中先改、譯文晚一步補的 PR 會被黃金樣本測試擋下。
  const LOCALE_NODE_FIELDS = ['name', 'label', 'description', 'awakening', 'unlockNote'];
  /** 顯示寬度：東亞全形字（CJK、全形符號、假名、韓文）算 2，其餘算 1。 */
  const displayWidth = (s: string) => [...s].reduce((w, ch) => w + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1), 0);
  const kwCodes = new Set(Object.values(opts.keywords).flatMap(v => (v && 'code' in v && typeof v.code === 'string' ? [v.code] : [])));
  const checkLocaleText = (at: string, v: unknown) => {
    if (typeof v !== 'string' || v.trim() === '') { push(`${at} 必須是非空字串`); return; }
    if ([...v].length > MAX_TEXT_LENGTH) push(`${at} 超過 ${MAX_TEXT_LENGTH} 字`);
    // 客戶端樣板沒填完的痕跡：{0}、<tag>、<color=…>、<br>。關鍵字一律寫成 #{CODE}（語言無關，改譯名不必動描述）。
    if (/\{\d+\}|<\/?[a-z][^>]*>/i.test(v)) push(`${at} 留有樣板佔位或標籤：${JSON.stringify(v)}`);
    for (const m of v.matchAll(/#\{([^}]*)\}/g)) {
      if (!kwCodes.has(m[1]!)) push(`${at} 的 #{${m[1]}} 不是 data/keywords.json 裡的 code`);
    }
  };
  for (const [lang, files] of Object.entries(opts.locales)) {
    const dir = `data/locales/${lang}`;
    if (!/^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(lang)) push(`規則 35(a): ${dir} 的資料夾名不是語言代碼`);
    if (files.nodes !== null) {
      if (!isPlainObject(files.nodes)) push(`規則 35(a): ${dir}/nodes.json 必須是 { 節點 id: {…} }`);
      else for (const [id, rec] of Object.entries(files.nodes)) {
        const at = `${dir}/nodes.json 的 ${id}`;
        const zh = isPlainObject(opts.nodeText) ? opts.nodeText[id] : undefined;
        if (!isPlainObject(zh)) {
          // 正本 SVG 還有這顆、只是 nodes.json 少了它：那是規則 19 的地盤，這裡不再報一次。
          if (!geomIds.has(id)) push(`規則 35(b): ${at} 不是 data/nodes.json 裡的節點`);
          continue;
        }
        if (!isPlainObject(rec)) { push(`規則 35(b): ${at} 必須是物件`); continue; }
        for (const key of Object.keys(rec)) {
          if (!LOCALE_NODE_FIELDS.includes(key)) { push(`規則 35(b): ${at} 有未知欄位 ${JSON.stringify(key)}`); continue; }
          checkLocaleText(`規則 35(c): ${at} 的 ${key}`, rec[key]);
        }
        if ('awakening' in rec && zh['type'] !== '骰子') push(`規則 35(b): ${at} 不是骰子，不該有 awakening`);
        if ('unlockNote' in rec && typeof opts.unlockExceptions?.[id]?.note !== 'string') {
          push(`規則 35(b): ${at} 的 unlockNote 在 data/unlock-exceptions.json 沒有對應的 note`);
        }
        // 畫布上實際畫的標籤：沒寫 label 時是譯名（localizeTree()）。上限按**寬度**算（全形 2、其餘 1，
        // 繁中 label 的 MAX_LABEL_LENGTH 個全形字＝這個寬度）：英文字母只有中文一半寬，用字數算會擋掉一堆畫得下的符文名。
        const shown = typeof rec['label'] === 'string' ? rec['label'] : rec['name'];
        if (typeof shown === 'string' && displayWidth(shown) > MAX_LABEL_LENGTH * 2) {
          push(`規則 35(c): ${at} 畫在畫布上的${'label' in rec ? ' label ' : '名稱（沒寫 label）'}太寬（寬度 ${displayWidth(shown)}，上限 ${MAX_LABEL_LENGTH * 2}，全形算 2）：補一個短的 label`);
        }
      }
    }
    if (files.keywords !== null) {
      const seenNames = new Map<string, string>();
      if (!isPlainObject(files.keywords)) push(`規則 35(a): ${dir}/keywords.json 必須是 { code: {…} }`);
      else for (const [code, rec] of Object.entries(files.keywords)) {
        const at = `${dir}/keywords.json 的 ${code}`;
        // 譯名就是譯文詞彙表的鍵：兩個 code 同名，其中一個的解釋會被另一個蓋掉；跟繁中詞同名，退回繁中的描述會查到譯文解釋。
        const name = isPlainObject(rec) ? rec['name'] : undefined;
        if (typeof name === 'string') {
          const other = seenNames.get(name);
          if (other !== undefined) push(`規則 35(d): ${at} 的 name ${JSON.stringify(name)} 跟 ${other} 重複`);
          else seenNames.set(name, code);
          if (Object.hasOwn(opts.keywords, name)) push(`規則 35(d): ${at} 的 name ${JSON.stringify(name)} 跟 data/keywords.json 的繁中詞同名`);
        }
        if (!kwCodes.has(code)) { push(`規則 35(d): ${at} 不是 data/keywords.json 裡的 code`); continue; }
        if (!isPlainObject(rec)) { push(`規則 35(d): ${at} 必須是物件`); continue; }
        for (const key of Object.keys(rec)) {
          if (key !== 'name' && key !== 'desc') { push(`規則 35(d): ${at} 有未知欄位 ${JSON.stringify(key)}`); continue; }
          checkLocaleText(`規則 35(d): ${at} 的 ${key}`, rec[key]);
        }
      }
    }
    if (files['dice-stats'] !== null) {
      // (e) 骰子數值：`stats` 是 { 規則 23(k) 的 key: 譯名 }，`notes` 是 { gameId: 備註譯文 }。鍵要是 dice-stats.json 用得到的；
      // 同一顆骰子兩項譯成同一個名字的話，卡片上是兩列一模一樣的名稱（繁中由 23(f) 擋，譯文在這裡擋）。
      const file = files['dice-stats'];
      const fileOk = isPlainObject(file) && Object.keys(file).every(k => k === 'stats' || k === 'notes')
        && isPlainObject(file['stats']) && (file['notes'] === undefined || isPlainObject(file['notes']));
      if (!fileOk) push(`規則 35(a): ${dir}/dice-stats.json 必須是 { stats: { key: 譯名 }, notes?: { gameId: 備註 } }`);
      else {
        const rec = file['stats'] as Record<string, unknown>;
        const notes = (file['notes'] ?? {}) as Record<string, unknown>;
        // 卡片把數值名稱與備註當純文字印（`statLabel()`／`statNote()` 不斷詞），`#{CODE}` 會原樣出現在畫面上。
        const checkStatText = (at: string, v: unknown) => {
          checkLocaleText(`規則 35(e): ${at}`, v);
          if (typeof v === 'string' && /#\{/.test(v)) push(`規則 35(e): ${at} 不能寫 #{CODE}（數值名稱與備註是純文字，不會展開成關鍵字；直接寫譯名）`);
        };
        for (const [gameId, v] of Object.entries(notes)) {
          const at = `${dir}/dice-stats.json 的 notes.${gameId}`;
          const entry = isPlainObject(opts.diceStats) ? opts.diceStats[gameId] : undefined;
          if (!isPlainObject(entry) || typeof entry['note'] !== 'string') { push(`規則 35(e): ${at} 在 data/dice-stats.json 沒有對應的 note`); continue; }
          checkStatText(at, v);
        }
        for (const [key, v] of Object.entries(rec)) {
          const at = `${dir}/dice-stats.json 的 ${key}`;
          if (statKeyLabel.size > 0 && !statKeyLabel.has(key)) { push(`規則 35(e): ${at} 不是 data/dice-stats.json 用到的 key`); continue; }
          checkStatText(at, v);
        }
        if (isPlainObject(opts.diceStats)) {
          for (const [gameId, e] of Object.entries(opts.diceStats)) {
            const stats = isPlainObject(e) && Array.isArray(e['stats']) ? e['stats'] as unknown[] : [];
            const seen = new Map<string, string>();
            for (const st of stats) {
              const k = isPlainObject(st) ? st['key'] : undefined;
              const name = typeof k === 'string' ? rec[k] : undefined;
              if (typeof name !== 'string') continue;
              const other = seen.get(name);
              if (other !== undefined) push(`規則 35(e): ${dir}/dice-stats.json 把 ${gameId} 的 ${other} 與 ${k} 都譯成 ${JSON.stringify(name)}`);
              else seen.set(name, k as string);
            }
          }
        }
      }
    }
    // (f) 戰術／怪物圖鑑／裂縫商店：{ 資料檔的 id: { 欄位: 譯文 } }。欄位只准繁中那一筆真的有的文字欄（戰術的子選項是 name／text）。
    // 同名不擋：裂縫商店同一效果的三個階級本來就同名（規則 27(j)）。
    const battleFiles = [
      ['tactics', opts.tactics, BATTLE_TEXT_FIELDS.tactics],
      ['boss', opts.boss, BATTLE_TEXT_FIELDS.boss],
      ['rift-shop', opts.riftShop, BATTLE_TEXT_FIELDS['rift-shop']],
    ] as const;
    for (const [name, source, fields] of battleFiles) {
      const file = files[name];
      if (file == null || !Array.isArray(source)) continue;
      if (!isPlainObject(file)) { push(`規則 35(a): ${dir}/${name}.json 必須是 { id: {…} }`); continue; }
      const zhById = new Map<string, { rec: Record<string, unknown>; fields: readonly string[] }>();
      for (const item of source) {
        if (!isPlainObject(item) || typeof item['id'] !== 'string') continue;
        zhById.set(item['id'], { rec: item, fields });
        if (Array.isArray(item['options'])) {
          for (const o of item['options']) if (isPlainObject(o) && typeof o['id'] === 'string') zhById.set(o['id'], { rec: o, fields: BATTLE_TEXT_FIELDS['tactic-options'] });
        }
      }
      for (const [id, rec] of Object.entries(file)) {
        const at = `${dir}/${name}.json 的 ${id}`;
        const zh = zhById.get(id);
        if (!zh) { push(`規則 35(f): ${at} 不是 data/${name}.json 裡的 id`); continue; }
        if (!isPlainObject(rec)) { push(`規則 35(f): ${at} 必須是物件`); continue; }
        for (const [key, v] of Object.entries(rec)) {
          if (!zh.fields.includes(key) || typeof zh.rec[key] !== 'string') { push(`規則 35(f): ${at} 有繁中那一筆沒有的欄位 ${JSON.stringify(key)}`); continue; }
          checkLocaleText(`規則 35(f): ${at} 的 ${key}`, v);
        }
      }
    }
    // (g) 神器／通行證任務／賽季：同 (f) 以 id 為鍵（通行證是 `relic-crystal.json` 的 `pass[].id`、賽季是 `eras[].id`）。
    // 神器的 `effect` 本來就帶 `{k}`（頁面代入 1 級～滿級），佔位集合要跟繁中那一筆一樣；`valueLabels` 要跟繁中一樣長。
    const holes = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join(',');
    const relicFiles = [
      ['relics', opts.relics],
      ['relic-crystal', isPlainObject(opts.relicCrystal) ? opts.relicCrystal['pass'] : undefined],
      ['seasons', isPlainObject(opts.seasons) ? opts.seasons['eras'] : undefined],
    ] as const;
    for (const [name, source] of relicFiles) {
      const file = files[name];
      if (file == null || !Array.isArray(source)) continue;
      if (!isPlainObject(file)) { push(`規則 35(a): ${dir}/${name}.json 必須是 { id: {…} }`); continue; }
      const fields: readonly string[] = RELIC_TEXT_FIELDS[name];
      const zhById = new Map(source.flatMap(it => (isPlainObject(it) && typeof it['id'] === 'string' ? [[it['id'], it] as const] : [])));
      for (const [id, rec] of Object.entries(file)) {
        const at = `${dir}/${name}.json 的 ${id}`;
        const zh = zhById.get(id);
        if (!zh) { push(`規則 35(g): ${at} 不是 data/${name}.json 裡的 id`); continue; }
        if (!isPlainObject(rec)) { push(`規則 35(g): ${at} 必須是物件`); continue; }
        for (const [key, v] of Object.entries(rec)) {
          const zv = zh[key];
          if (!fields.includes(key) || zv === undefined) { push(`規則 35(g): ${at} 有繁中那一筆沒有的欄位 ${JSON.stringify(key)}`); continue; }
          if (Array.isArray(zv)) {
            if (!Array.isArray(v) || v.length !== zv.length) { push(`規則 35(g): ${at} 的 ${key} 要是跟繁中一樣長（${zv.length}）的字串陣列`); continue; }
            v.forEach((x, i) => checkLocaleText(`規則 35(g): ${at} 的 ${key}[${i}]`, x));
            // 規則 32(o) 要繁中表頭互異，譯文同理：同名的兩欄分不出誰是誰。
            if (v.every(x => typeof x === 'string') && new Set(v).size !== v.length) push(`規則 35(g): ${at} 的 ${key} 有重複的名稱`);
          } else if (key === 'effect' && typeof zv === 'string' && typeof v === 'string') {
            if (holes(v) !== holes(zv)) push(`規則 35(g): ${at} 的 effect 佔位 ${holes(v) || '（無）'} 跟繁中的 ${holes(zv)} 不一樣`);
            // 佔位對得上時再看單位：逐級表的單位從繁中效果句讀（`relicUnit()`）再換成這個語言的寫法，效果句本身用譯文，
            // 兩邊的單位要一致，否則效果句寫「%」、表格寫「s」。只看有單位寫法的語言、有字的單位。
            else if (lang in RELIC_DICT) {
              for (const m of zv.matchAll(/\{(\d+)\}/g)) {
                const want = unitLabel(relicUnit(zv, Number(m[1])), lang as Lang);
                if (want !== '' && !v.includes(`{${m[1]}}${want}`)) push(`規則 35(g): ${at} 的 effect 裡 {${m[1]}} 後面要接單位「${want}」（逐級表印的單位）`);
              }
            }
            checkLocaleText(`規則 35(g): ${at} 的 effect`, v.replace(/\{\d+\}/g, 'N'));
          } else {
            checkLocaleText(`規則 35(g): ${at} 的 ${key}`, v);
          }
        }
      }
    }
    // (h) 獎勵（`/rewards`）：鍵是 `data/rewards.json` 裡的 id（`rewardTextSlots()` 列出的模式、任務、成就群組、段落、收藏品 `itemId`），
    // 欄位只准繁中那一筆有字的；另有保留鍵 `currencies`（貨幣種類 → 名稱，種類要是資料裡真的發的）。
    // 段落圖的 alt 寫成一個帶 `{n}` 的樣板（`tierAlt`，頁面代入連勝數）。
    if (files.rewards != null && opts.rewards != null) {
      const file = files.rewards;
      let slots: RewardTextSlot[] | null = null;
      try { slots = rewardTextSlots(opts.rewards as RewardCatalog); } catch {
        push('規則 35(h): data/rewards.json 的形狀讀不出可翻的欄位（獎勵資料本身由 tests/data/rewards.test.ts 守）');
      }
      if (!isPlainObject(file)) push(`規則 35(a): ${dir}/rewards.json 必須是 { id: {…} }`);
      else if (slots) {
        const byId = new Map(slots.map(sl => [sl.id, sl.fields]));
        const kinds = new Set(allRewardGrants(opts.rewards as RewardCatalog).flatMap(g => (g.type === 'currency' ? [g.kind] : [])));
        for (const [id, rec] of Object.entries(file)) {
          const at = `${dir}/rewards.json 的 ${id}`;
          if (id === REWARD_CURRENCY_KEY) {
            if (!isPlainObject(rec)) { push(`規則 35(h): ${at} 必須是 { 貨幣種類: 名稱 }`); continue; }
            for (const [kind, v] of Object.entries(rec)) {
              if (!kinds.has(kind)) push(`規則 35(h): ${at} 的 ${kind} 不是 data/rewards.json 發的貨幣`);
              else if (typeof v === 'string' && /#\{|\{\w+\}/.test(v)) push(`規則 35(h): ${at} 的 ${kind} 是純文字，不能寫 #{CODE} 或 {佔位}：${JSON.stringify(v)}`);
              else checkLocaleText(`規則 35(h): ${at} 的 ${kind}`, v);
            }
            continue;
          }
          const zh = byId.get(id);
          if (!zh) { push(`規則 35(h): ${at} 不是 data/rewards.json 裡可以翻的 id`); continue; }
          if (!isPlainObject(rec)) { push(`規則 35(h): ${at} 必須是物件`); continue; }
          for (const [key, v] of Object.entries(rec)) {
            if (!Object.hasOwn(zh, key)) { push(`規則 35(h): ${at} 有繁中那一筆沒有的欄位 ${JSON.stringify(key)}`); continue; }
            if (key === TIER_ALT_FIELD && (typeof v !== 'string' || !v.includes('{n}'))) { push(`規則 35(h): ${at} 的 ${key} 要是帶 {n}（連勝數）的樣板`); continue; }
            // 獎勵頁把這些字當純文字印（不斷詞、不代入），`#{CODE}` 與 `{n}` 會原樣出現在畫面上；只有 tierAlt 的 {n} 由頁面代入。
            const plain = typeof v === 'string' && key === TIER_ALT_FIELD ? v.replaceAll('{n}', 'N') : v;
            if (typeof plain === 'string' && /#\{|\{\w+\}/.test(plain)) { push(`規則 35(h): ${at} 的 ${key} 是純文字，不能寫 #{CODE} 或 {佔位}：${JSON.stringify(v)}`); continue; }
            checkLocaleText(`規則 35(h): ${at} 的 ${key}`, plain);
          }
        }
      }
    }
    // (i) `/board` 局外加成的說明樣板：`offgame-effects.json` 裡有 `template` 的那幾筆是本站手寫的句子（不是遊戲文字），
    // 譯文以節點 id 為鍵、欄位只有 `template`；`{V}`／`{V2}` 由頁面代入數值，集合要跟繁中一樣。
    // 沒有 `template` 的 mechanic 用的是節點描述（規則 35(b) 的 `description`），不在這裡。
    // 繁中那份缺席或形狀不對時讓路給規則 28（同 (f)／(g) 遇到沒有資料檔時跳過），不然每一筆譯文都會被報成「不是有 template 的節點」。
    const zhOffgame = isPlainObject(opts.offgameEffects) && isPlainObject(opts.offgameEffects.effects) ? opts.offgameEffects.effects : null;
    if (files['offgame-effects'] != null && zhOffgame !== null) {
      const file = files['offgame-effects'];
      const zhEffects = zhOffgame;
      const holes = (t: string) => [...new Set([...t.matchAll(/\{(V2?)\}/g)].map(m => m[1]))].sort().join(',');
      if (!isPlainObject(file)) push(`規則 35(a): ${dir}/offgame-effects.json 必須是 { 節點 id: { template } }`);
      else {
        for (const [id, rec] of Object.entries(file)) {
          const at = `${dir}/offgame-effects.json 的 ${id}`;
          const zh = zhEffects[id];
          const zt = isPlainObject(zh) && typeof zh.template === 'string' ? zh.template : null;
          if (zt === null) { push(`規則 35(i): ${at} 不是 data/offgame-effects.json 裡有 template 的節點`); continue; }
          if (!isPlainObject(rec)) { push(`規則 35(i): ${at} 必須是 { template }`); continue; }
          for (const [key, v] of Object.entries(rec)) {
            if (key !== 'template') { push(`規則 35(i): ${at} 只能有 template 欄位，不能有 ${JSON.stringify(key)}`); continue; }
            if (typeof v !== 'string' || v.trim() === '') { checkLocaleText(`規則 35(i): ${at} 的 template`, v); continue; }
            if (holes(v) !== holes(zt)) { push(`規則 35(i): ${at} 的佔位 ${holes(v) || '（無）'} 跟繁中的 ${holes(zt) || '（無）'} 不一樣`); continue; }
            const plain = v.replace(/\{V2?\}/g, 'N');
            // 明細面板把它當純文字印（只代入 {V}／{V2}，不跑 plainDescription()），`#`、`#{CODE}` 與其他佔位會原樣出現在畫面上。
            if (/#|\{\w*\}/.test(plain)) { push(`規則 35(i): ${at} 的 template 是純文字，只能有 {V}／{V2}，不能有 # 標記：${JSON.stringify(v)}`); continue; }
            checkLocaleText(`規則 35(i): ${at} 的 template`, plain);
          }
        }
      }
    }
  }

  return { errors, warnings };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // 讀資料檔本身也是閘門的一部分：每一個 readFileSync／JSON.parse 都是一個未捕捉例外的入口，
  // 檔案被刪或 JSON 少一個逗號時，`npm run validate` 印出來的是 stack trace 而不是
  // 「❌ N 個問題」，一條規則都沒跑。所以讀檔一律走這支，讀不到就變成指得出檔名的錯誤。
  //
  // 「檔案不存在」與「檔案壞掉」刻意分開：`ValidateOpts` 有幾份資料檔本來就備好了一條
  // 「傳 null ＝沒有這份資料，該規則只警告」的路（upgrade-cost／unlock-exceptions／changelog／
  // board-icons／dice3-icons），CLI 過去走不到它。解析失敗則一律是錯——那是「有這份資料，但它壞了」，
  // 不是「沒有」。⚠️ maxlevel-official 刻意必填（見 `ValidateOpts.maxLevelOfficial`）。
  const fileErrors: string[] = [];
  const readDataFile = (path: string, optional: boolean): unknown => {
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (optional && err.code === 'ENOENT') return null;
      fileErrors.push(`資料檔 ${path} 讀不到：${err.message}`);
      return null;
    }
    try {
      return JSON.parse(text);
    } catch (e) {
      fileErrors.push(`資料檔 ${path} 不是合法的 JSON：${(e as Error).message}`);
      return null;
    }
  };

  let svgText = '';
  try {
    svgText = readFileSync('data/dice-tree.svg', 'utf8');
  } catch (e) {
    fileErrors.push(`資料正本 data/dice-tree.svg 讀不到：${(e as Error).message}`);
  }
  const opts: ValidateOpts = {
    keywords: (readDataFile('data/keywords.json', false) ?? {}) as Record<string, GlossaryRecord>,
    upgradeCostTable: readDataFile('data/upgrade-cost.json', true),
    nodeText: readDataFile('data/nodes.json', false),
    maxLevelOfficial: readDataFile('data/maxlevel-official.json', false),
    unlockExceptions: readDataFile('data/unlock-exceptions.json', true) as Record<string, { unlockVia: string; note?: unknown; unlockPaid?: unknown; bypassPrereq?: unknown }> | null,
    changelog: readDataFile('data/changelog.json', true),
    iconsDir: 'data/icons',
    dataDir: 'data',
    boardIcons: readDataFile('data/board-icons.json', true),
    boardIconsDir: 'data/board-icons',
    dice3Icons: readDataFile('data/dice3-icons.json', true),
    dice3IconsDir: 'data/dice3-icons',
    passiveUpgradeCost: readDataFile('data/passive-upgrade-cost.json', true),
    diceStats: readDataFile('data/dice-stats.json', true),
    tactics: readDataFile('data/tactics.json', true),
    tacticIconsDir: 'data/tactic-icons',
    boss: readDataFile('data/boss.json', true),
    bossIconsDir: 'data/boss-icons',
    prereqRanks: readDataFile('data/prereq-ranks.json', true),
    riftShop: readDataFile('data/rift-shop.json', true),
    riftShopIconsDir: 'data/rift-shop-icons',
    relics: readDataFile('data/relics.json', true),
    relicIconsDir: 'data/relic-icons',
    relicLevels: readDataFile('data/relic-levels.json', true),
    relicCrystal: readDataFile('data/relic-crystal.json', true),
    seasons: readDataFile('data/seasons.json', true),
    rewards: readDataFile('data/rewards.json', true),
    offgameEffects: readDataFile('data/offgame-effects.json', true),
    events: readDataFile('data/events.json', true),
    eventShotsDir: 'public/events',
    locales: (() => {
      try { return readLocales('data/locales'); } catch (e) {
        fileErrors.push((e as Error).message);
        return {};
      }
    })(),
  };

  // 有資料檔讀不到時就停在這裡：接下來每一條規則都會拿著一份空殼在猜，噴出來的幾百條錯誤
  // 只會把真正的原因埋掉（跟「幾何規則不吃 withText」同一個判準）。
  if (fileErrors.length > 0) {
    fileErrors.forEach(m => console.error(`❌ ${m}`));
    console.log(`❌ ${fileErrors.length} 個資料檔讀不到或不是合法的 JSON，其餘規則未執行`);
    process.exit(1);
  }

  const { errors, warnings } = validate(svgText, opts);
  warnings.forEach(w => console.warn(`⚠️  ${w}`));
  errors.forEach(e => console.error(e));
  console.log(errors.length === 0 ? '✅ 驗證通過' : `❌ ${errors.length} 個問題`);
  process.exit(errors.length === 0 ? 0 : 1);
}
