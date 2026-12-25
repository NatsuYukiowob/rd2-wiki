export type NodeType = 'dice' | 'rune' | 'passive' | 'support';
export type Branch = 'nature' | 'engineering' | 'magic' | 'order' | 'chaos';
export type Element = Branch | 'support';
/**
 * 玩家被動的細分類（遊戲資料表的「種類」欄）。
 *
 * `type` 只分四種，70 個玩家被動全擠在同一格；遊戲自己是分五類的，而且差別對玩家是實的：
 * 「系別屬性」只加本系骰子、「全骰屬性」加全部，兩者常常同名同描述格式，光看 `type` 分不出來。
 *
 * `support-upgrade` 是本站的命名：遊戲資料表把支援角色與它的冷卻縮減都標成「支援」，
 * 但前者是 `type === 'support'` 的節點、後者是玩家被動，混用同一個字會讓面板寫出
 * 「支援 · 支援」與「玩家被動 · 支援」兩種都看不懂的組合。
 */
export type PassiveCategory =
  | 'branch-stat' | 'global-stat' | 'branch-skill' | 'player-passive' | 'support-upgrade';
export type Shape = 'rect' | 'diamond' | 'circle' | 'hex';
/**
 * 節點的取得方式——它只說「靠什麼開門」，**不等於「要不要付錢」**。
 *
 * ⚠️ 這兩件事一度被綁在一起（`cost` 以外＝不用付錢），2026-08-23 拆開了：官方資料表
 * v1.0.3 v2 把恐懼骰子寫成「合作累積900擊殺後，使用8核心解鎖」。付不付錢現在看
 * `unlockPaid`，`sumUnlockCost()` 與 `upgradeTableApplies()` 兩邊排除的判準都是
 * `unlockVia === 'cost' || unlockPaid`。
 *
 * `quest` 與 `achievement` 分開：前者是遊戲裡的任務系統（新手任務點數），後者是累計進度
 * 獎勵（合作擊殺數、競技場分數）。玩家拿到它們的路徑完全不同，混成一種的話面板只能寫
 * 「任務解鎖」，而那對一顆要靠競技場積分才拿得到的骰子是錯的。
 */
export type UnlockVia = 'cost' | 'quest' | 'default' | 'achievement';
export type GrowthUnit = '%' | 's' | 'count' | 'x' | '';

/**
 * 一筆花費：骰子核心、金幣，加上零到多種**超越核心**（`mythic`）。
 *
 * 超越核心是每顆超越骰子各自專屬的貨幣（1.1.0 太陽核心、1.1.2 齒輪二階核心……），鍵是
 * `src/lib/currency.ts` 的 `MYTHIC_CORES[].kind`，值是數量。**新增一顆超越骰子不改這個型別**，
 * 只在那份登記表加一筆。
 *
 * ⚠️ **`mythic` 缺席＝沒有任何超越核心**，有的話裡面每個值都 > 0（`cost.ts` 的 `addCost`／
 * `subCost` 負責維持這個正規形）。它是選填的理由是 tree.json：241 顆節點裡只有超越骰子那幾顆
 * 花得到超越核心，每顆都背一個空物件（或一個 `"solar":0`，1.1.0 的寫法）是白佔 gzip 預算。
 * 代價是**不可以對 `mythic` 裡的數字直接做加減**——一律走 `cost.ts` 的 `addCost()`／`subCost()`／
 * `mythicAmount()`，型別上 `c.mythic?.solar` 是 `number | undefined`，直接相加編譯不過，正是要的效果。
 * `core`／`gold` 仍然必填：它們是每一顆節點都有的東西，缺席當 0 會讓漏寫的那一處安靜地變 NaN。
 */
export interface Cost { core: number; gold: number; mythic?: MythicCores }
/** 超越核心的數量表，鍵是 `MYTHIC_CORES[].kind`。 */
export type MythicCores = Readonly<Record<string, number>>;
export interface Growth { base: number; perLevel: number; unit: GrowthUnit }
export interface ParsedCost { cost: Cost }

export interface TreeNode {
  id: string;
  branch: Branch;
  element: Element;
  type: NodeType;
  name: string;
  label: string;
  shape: Shape;
  size: [number, number];
  x: number;
  y: number;
  unlockCost: Cost;
  unlockVia: UnlockVia;
  /**
   * 官方資料表寫的取得條件原文（「合作累積2100擊殺後，從討伐獎勵領取（無視骰子樹前置）」）。
   *
   * 只有 `unlockVia !== 'cost'` 的節點才有，來源是 `data/unlock-exceptions.json` 的 `note`。
   * 面板優先顯示它而不是「任務解鎖」這種分類詞——分類詞只說得出「不是用買的」，玩家真正
   * 需要知道的是「那要怎麼拿」。沒有原文時才退回分類詞，所以這個欄位是可選的。
   */
  unlockNote?: string;
  /**
   * 成就／任務只是開門，玩家仍要付 `unlockCost` 那一筆。
   *
   * `unlockVia` 原本被當成「非 cost ＝ 不用付錢」在用，但官方資料表 v1.0.3 v2 把恐懼骰子
   * 寫成「合作累積900擊殺後，**使用8核心解鎖**」——條件與價錢是兩回事。沒有這個旗標的話，
   * 那 8 核心會從每一條經過它的前置鏈裡安靜消失（`sumUnlockCost()` 直接跳過非 cost 節點），
   * 而畫面上不會有任何地方說話。只在為真時才寫進 tree.json。
   */
  unlockPaid?: true;
  /**
   * 這顆從骰子樹外面直接領得到，不必解前置（官方原文：「無視骰子樹前置」）。
   *
   * 目前是貪婪骰子（討伐獎勵）與空虛骰子（競技場通行證）。它**不改變圖結構**——邊照樣存在、
   * 239／248 不變，只有 `prerequisiteChain()` 走到它時停止往上追祖先。`/tree` 上指向它的
   * 那條邊會畫成虛線（見 `src/lib/canvas/painter.ts`）。只在為真時才寫進 tree.json。
   */
  bypassPrereq?: true;
  /**
   * 「某個祖先要先練到某等級」才解得開這一顆（客戶端 `DiceTreeNodeTable` 的
   * `NeedNode`／`NeedNodeRank`）。鍵是祖先節點 id，值是它要達到的等級。
   *
   * 骰子樹的邊只表達得出「那顆要先解開」，表達不出「而且要練到 Lv.50」——太陽骰子（`1501`）
   * 除了 `1301`／`1401` 兩條入邊之外，還要求 `1201` 子彈傷害%增加練滿 50 級。圖結構不必改
   * （`1201` 本來就是那兩顆的前置），新的是這個等級門檻。
   *
   * ⚠️ **只在有值的節點上放這個欄位**，而且只收 rank ≥ 2 的條目：rank 1 就是「解鎖」，邊已經
   * 說過了。240 顆節點各掛一個空物件會吃掉 tree.json 僅存的 gzip 餘裕（同 `wip`／`category`
   * 的作法）。資料正本是 `data/prereq-ranks.json`，規則 26 守它。
   */
  prereqRanks?: Record<string, number>;
  maxLevel: number;
  prereqMode: null;
  upgradeCost: null;
  description: string;
  /**
   * 骰子覺醒：該骰子達到 7 骰點時自動啟用的效果，只有 `type === 'dice'` 的節點才有。
   *
   * 它不是骰子樹上的節點——不用花核心或金幣解鎖、沒有前置、也不參與成本計算，所以刻意
   * 掛在骰子身上當一個欄位，而不是新增 41 個節點（那會動到 239／248 這組不變量，
   * 也會讓「解鎖成本」憑空多出一筆玩家其實不用付的錢）。
   */
  awakening?: string;
  /** 玩家被動的細分類；只有 `type === 'passive'` 的節點有（規則 16）。 */
  category?: PassiveCategory;
  /** 描述文字（不含 awakening）裡用到的 `#關鍵字`。 */
  keywords: string[];
  growth: Growth | null;
  dataIssue: 'placeholder' | 'no-growth' | null;
  icon: string;
  /**
   * `data-wip="1"`＝先佔位、還沒接線（規則 6(c)／6(d)）。只有在為真時才寫進 tree.json，
   * 所以現況（0 個 wip 節點）不佔任何 gzip 預算。
   *
   * 它進到產物裡是為了讓 PR 差異摘要看得見「誰被標成 wip、誰被取消 wip」——那個標記會讓節點
   * 豁免圖結構檢查，是資料裡權限最大的一個開關，改動它必須在留言上留下痕跡。
   */
  wip?: true;
}

export type Edge = [string, string];

/**
 * 一條遊戲內建的狀態詞彙（`#關鍵字`）解釋，資料正本是 `data/keywords.json`——那份檔案抄自
 * 遊戲資源包自己的詞彙表，同時扮演兩個角色：規則 8 的 `#` 標記白名單，以及玩家看得到的解釋。
 * 兩者刻意共用一份，才不會出現「白名單有這個詞、但站上點開沒有解釋」的半套資料。
 */
export interface GlossaryEntry {
  /** 遊戲資源包裡的代碼（例如 FROZEN）。給貢獻者對照原始資料用，站台不顯示。 */
  code: string;
  /**
   * 遊戲內這個標記的底色；同色代表同一類機制（橘＝骰子機制、紫＝減益、藍＝召喚物…）。
   * ⚠️ 進到 `GlossaryDisplay`（tree.json 的 `meta.glossary`、`displayGlossary()`）之後是**字色**
   * （`textColor()` 換過），不是官方色碼——不要拿那份去 `groupOfColor()`。
   */
  color: string;
  desc: string;
}

/**
 * 詞彙表送進 tree.json 的形狀：`code` 只在 `data/keywords.json` 裡給貢獻者比對遊戲資源檔用，
 * 站台一個字都不顯示，所以不隨每次載入送給瀏覽器（39 條省下約 0.7 KB，而 gzip 預算只有 20 KB）。
 */
export type GlossaryDisplay = Omit<GlossaryEntry, 'code'>;

/**
 * 同一個遊戲代碼被官方翻成兩個顯示名時，把後出現的那個指回本尊，而不是抄一份解釋。
 *
 * 實例（v1.0.1 資源包）：`TRANSFER` 在詞彙表裡是 `#SP怪物`，貪婪骰子的覺醒文案卻寫 `#傳送`；
 * `SOW` 在詞彙表裡是 `#果實`，花骰子的覺醒文案卻寫 `#播種`。兩份解釋各留一份的話，
 * 哪天上游改了字，只會有一邊被更新而且沒有人會發現。
 */
export interface GlossaryAlias { aliasOf: string }

/** `data/keywords.json` 裡一則詞條的兩種可能形狀。 */
export type GlossaryRecord = GlossaryEntry | GlossaryAlias;

export function isGlossaryAlias(r: GlossaryRecord): r is GlossaryAlias {
  return 'aliasOf' in r;
}

/**
 * 技能升級花費表（`data/upgrade-cost.json`）。
 *
 * ⚠️ **只適用骰子符文**，`appliesTo` 就是拿來擋這件事的：玩家被動的等級上限有 10／15／20／
 * 50／100 五種、單價也各不相同（金幣 3,000 到 15,000），套這張表會算出一個看起來很專業的
 * 錯數字。`level 1` 那一列就是解鎖那一次，金額與符文 `data-cost` 的首級金幣相同（規則 15 對過）。
 */
export interface UpgradeCostTable {
  appliesTo: { type: NodeType; maxLevel: number };
  levels: LevelCost[];
}

/**
 * 一張逐級升級表的一列。`level 1` 是解鎖那一次，算升級追加花費時一律跳過（見 upgradeExtraCost）。
 *
 * ⚠️ `mythic`（超越核心）是**選填**的，缺席＝這一級不花任何超越核心：這個形狀直接對應社群維護的兩份
 * JSON（`data/upgrade-cost.json`／`data/passive-upgrade-cost.json`），只有超越骰子符文那幾張 special
 * 表才用得到它。`upgradeExtraCost()` 一律走 `addCost()` 累加，不必寫 `?? 0`。
 */
export interface LevelCost { level: number; gold: number; core: number; mythic?: MythicCores }

/**
 * 官方升級費用表的一個區間：`from`~`to` 每一級都花 `gold`，而 `core` **只在 `from` 那一級收一次**。
 *
 * 這是官方表格自己的寫法——它只列 `Lv.5→6`／`Lv.10→11` 這些跨區間的格子（例如 `16000+6`），
 * 並在表頭註明「等級5以後未說明之等級費用以前一級所需金幣資源相同」。照逐級展開存進 JSON 的話，
 * 那 100 級的 tier F 要寫 99 列，而且沒有任何地方看得出「這一段是同一個區間」。
 *
 * ⚠️ **刻意沒有超越核心欄位**：超越核心只出現在超越骰子與它的符文上，那是骰子分支的東西，
 * 而 tier 制只服務玩家被動與支援。留一個永遠是空的欄位在這裡，只會讓下一個人以為它有用。
 */
export interface UpgradeBand { from: number; to: number; gold: number; core: number }

/** 一個升級 tier：等級上限與解鎖金幣是它的識別（見 tierKeyOf），bands 是 Lv.2 之後的費用。 */
export interface UpgradeTier { maxLevel: number; unlockGold: number; bands: UpgradeBand[] }

/**
 * 玩家被動／支援的升級費用表（`data/passive-upgrade-cost.json`），另含少數不適用任何通用表的特例。
 *
 * ⚠️ **這份資料不進 `tree.json`**：tier 是 `(maxLevel, unlockCost.gold)` 的純函數，那兩個欄位
 * 產物裡本來就有，複製一份 `costTier` 欄位進去只是拿 gzip 預算換一個推得出來的值。
 * `/sim` 是靜態頁，建置期直接讀這個檔。
 */
export interface PassiveUpgradeCost {
  note: string;
  source: string;
  /** 鍵是官方表格的升級類型代號（A–F）。 */
  tiers: Record<string, UpgradeTier>;
  /** 鍵是節點 id。官方表格單獨列出來、套不進任何 tier 的節點（目前只有 `4303`）。 */
  special: Record<string, { maxLevel: number; levels: LevelCost[] }>;
}

/**
 * `data/prereq-ranks.json`：「某個祖先要先練到某等級」的解鎖條件。
 *
 * ⚠️ **這份資料沒有自動來源**（同 `unlock-exceptions.json`）：它抄自客戶端 `DiceTreeNodeTable`
 * 的 `NeedNode`／`NeedNodeRank`，而正本 SVG 與 `nodes.json` 都沒有欄位放得下它。`build-data`
 * 讀它時只有一個 `as` 斷言＝執行期零檢查，所以規則 26 是它唯一的防線。
 *
 * `ranks` 的外層鍵是「被擋住的節點」，內層鍵是它的祖先、值是那個祖先要達到的等級。
 * **只收 rank ≥ 2 的條目**：rank 1 就是「解鎖」，骰子樹的邊已經表達過那件事。
 */
export interface PrereqRanks {
  note: string;
  source: string;
  ranks: Record<string, Record<string, number>>;
}

/**
 * 官方資料表在「技能效果」欄標註的滿級數值（`Lv.50：216%`），鍵是 `data-game-id`。
 *
 * 它不進 tree.json，也不給站台顯示——站台的滿級值是 `maxLevelValue()` 從 `growth` 現推的。
 * 這份資料存在的唯一目的是**反向驗算那個推導**（規則 17）：`growth` 是用正則從一段中文描述
 * 裡挖出來的，描述少一個 `(+4%)`、多一個負號、或括號寫成全形，解析結果都會安靜地變成
 * 「沒有成長值」或「每級 −0.2 秒」，而所有既有規則都照樣放行。拿官方自己算好的滿級值來對，
 * 是唯一能從外部指出「這段描述被解析成別的意思」的東西。
 */
export interface MaxLevelOfficial {
  note: string;
  source: string;
  values: Record<string, { level: number; value: number; unit: GrowthUnit }>;
}

export interface TreeMeta {
  svgVersion: string;
  gameBundle: string;
  /** 玩家在遊戲裡看得到的版本號（例如 1.0.1），跟 gameBundle 的內部資源包編號是兩件事。 */
  gameVersion: string;
  updated: string;
  viewBox: [number, number, number, number];
  roots: string[];
  bounds: Record<Branch, [number, number, number, number]>;
  totalUnlockCost: Cost;
  /**
   * 節點描述裡真的用得到的 `#關鍵字` 解釋。刻意只放用得到的（含這些解釋自己再引用到的詞），
   * 不是整份 data/keywords.json：白名單是資料規則、要涵蓋未來的資料，而這裡是要傳到瀏覽器的
   * 位元組，得受 tree.json 的 gzip 預算管。
   */
  glossary: Record<string, GlossaryDisplay>;
  /** 技能升級花費表；正本沒有這份資料時是 null，站台就不顯示累計花費。 */
  upgradeCostTable: UpgradeCostTable | null;
  // sprite.size 是圖集本身的實際像素尺寸 [寬, 高]；渲染時巢狀 <image> 的 width/height
  // 必須設成這組數字（不能省略，也不能亂填），否則圖集會被錯誤縮放、每個格子跟著錯位。
  sprite: { url: string; size: [number, number]; index: Record<string, [number, number, number, number]> };
  /**
   * 骰子樹正中央的樞紐裝飾（遊戲內的「骰子樹」本體）。它不是 239 個節點之一——沒有 id、
   * 沒有花費，不參與成本計算、祖先高亮與篩選，只是畫面正中央的錨點，五顆起手骰從它放射出去。
   * 正本沒有這一組時是 null，站台就不畫。
   */
  center: {
    x: number;
    y: number;
    size: [number, number];
    url: string;
    /** 樞紐放射線連到的節點 id（＝五顆起手骰）。 */
    links: string[];
    label: string;
    /** 標籤基線相對樞紐中心的垂直位移（正本說了算，見 tools/lib/svg-parse.ts 的說明）。 */
    labelDy: number;
  } | null;
}

export interface TreeData { meta: TreeMeta; nodes: TreeNode[]; edges: Edge[] }

/**
 * 一顆骰子的一項數值。四個檔位的值都是官方資料表直接給的，不是本站算的——
 * 攻擊速度那一欄是「基礎值 ÷ 骰點」，自己算會在小數位上跟遊戲內顯示對不起來。
 *
 * `dice7` 以下四個欄位**要嘛全有要嘛全無**：官方的「骰子強化數據」分頁只收錄會隨骰點或
 * 對局內 SP 強化改變的項目，沒被收錄就代表它是固定值（基本面板上有、但永遠是那個數）。
 */
export interface DiceStat {
  label: string;
  /**
   * 穩定鍵：客戶端的 localization key（客戶端沒有這個詞時是 `site_` 開頭的自訂鍵）。譯文
   * `data/locales/<語言>/dice-stats.json` 以它為鍵。規則 23(k) 要求每一項都有；型別選填，是讓只算數值的測試樣本不必帶。
   */
  key?: string;
  /** 1 骰點、SP 強化 Lv.1 的值。含單位，直接印。 */
  base: string;
  /** 7 骰點、SP 強化 Lv.1。 */
  dice7?: string;
  /** 1 骰點、SP 強化 Lv.15。 */
  lv15?: string;
  /** 7 骰點、SP 強化 Lv.15。 */
  lv15dice7?: string;
  /** 官方寫的骰點成長規則原文（例：`每提升1骰點：+100`）。 */
  diceGrowth?: string;
  /** 官方寫的 SP 強化規則原文（例：`每強化1級：+150`）。 */
  spGrowth?: string;
}

/**
 * 一顆骰子在「骰子基本能力值」分頁上的那一列。
 *
 * 「目標」也是 `stats` 的一員（排在攻擊速度與能力1 之間，跟官方面板同順序），不是另一個欄位
 * ——渲染端因此不必靠索引把它插進陣列中間。它沒有強化檔位，會被 `isFixed()` 判成固定項目。
 */
export interface DiceStatEntry {
  name: string;
  /** 官方對這顆骰子的特殊機制註記；沒有就省略，不要寫空字串。 */
  note?: string;
  stats: DiceStat[];
}

/** `data/dice-stats.json`：以 gameId 為鍵。刻意不進 tree.json，見該檔的說明。 */
export type DiceStatsTable = Record<string, DiceStatEntry>;

/**
 * 戰術的階段（客戶端 `TacticsEffectTable.TacticPhase`：Early／Mid／Late／Final）。
 * `終盤`（Final）是 1.1.2 新增的第四個階段，中文名是本站的命名
 * （Yuki 2026-09-18 裁決；客戶端 localization 裡沒有階段名稱）。
 */
export type TacticStage = '前期' | '中期' | '後期' | '終盤';
/**
 * 三模式候選池鍵。可用性與文本分開，不從 Coop=true 或合作文本推導。
 */
export type TacticMode = 'coopNormal' | 'coopHard' | 'versus';

/** AugmentData 子選項繼承父戰術的階段與可用模式，不是獨立戰術。 */
export interface TacticOption {
  id: string;
  name: string;
  text: string;
  gameId: string;
  icon: string;
}

/**
 * 一條戰術（`data/tactics.json` 的一筆）。
 *
 * 不是骰子樹的節點：不花錢解鎖、沒有前置、不參與成本計算，所以**不進 `data/dice-tree.svg`
 * 也不進 tree.json**（塞進去會同時弄壞 239／248 的節點邊數與全樹解鎖成本）。
 */
export interface Tactic {
  /** 官方戰術編號。Augment 子項存於 options，不在頂層獨立計數。 */
  id: string;
  /** 官方名稱。子選項在資料表裡帶 `↳ ` 前綴，落地時已去掉——那是版面，不是名字。 */
  name: string;
  stage: TacticStage;
  /** 依已驗證候選池記錄；不得從 coop 文本是否存在推導。 */
  availability: Record<TacticMode, boolean>;
  /** 對戰模式的效果全文。 */
  versus?: string;
  /** 合作一般／困難共用的已格式化全文；即使與 versus 相同也不省略。 */
  coop?: string;
  options?: TacticOption[];
  /** 官方資料表的「內部ID」欄，玩家拿本站對照官方表的鍵。同 `TreeNode.gameId` 的角色。 */
  gameId: string;
  /** `data/tactic-icons/` 底下來源 PNG 的內容 sha256 前 12 碼。 */
  icon: string;
  /**
   * 上游資料本身的問題，站台照樣呈現但標記出來讓它可被查詢。
   *
   * `upstream-icon`：62 炸彈狂的「圖示檔名」欄被上游寫成 `UpgradeSPMinusPer.png`
   * （那是 2 研究加速的圖，而它自己的內部ID 是 `BombDiceSpawnOnMerge`），素材裡沒有
   * 炸彈狂專屬圖。Yuki 2026-08-26 裁決照上游用，畫面上不標。
   */
  dataIssue?: 'upstream-icon';
}

/**
 * 怪物圖鑑的難度（客戶端 `MinionTable.CollectionDifficulty`）。
 *
 * ⚠️ **只有三個值**。困難／地獄版首領在客戶端是同一張表的另一段，內部ID 靠 `_hard`／`_hell` 後綴
 * 區分——但那是 join key 不是難度來源，難度要自己一欄，否則「靠 gameId 結尾判斷」這種推導哪天
 * 上游改了命名就整批分錯組。
 */
export type BossDifficulty = '一般' | '困難' | '地獄';

/** 怪物圖鑑的種類（客戶端 `MinionTable.MinionType`：`Boss` → 首領，`Speed`／`Big`／`Hunt` → 一般怪物）。 */
export type MonsterKind = '一般怪物' | '首領';

/**
 * 怪物圖鑑的一筆（`data/boss.json`）。同 `Tactic`，不是節點。
 *
 * 收錄範圍＝客戶端 `MinionTable.CollectionUse === True` 的列（1.1.3 起的遊戲內「怪物圖鑑」）。
 * 檔名與型別名沿用 1.1.3 以前「只收首領」時的 `boss`——一般怪物靠 `kind` 區分，不另開一份檔。
 */
export interface Boss {
  id: string;
  name: string;
  /** 效果全文。⚠️ 含 `#關鍵字` 標記（蛇王的 `#一般怪物`），要走 `renderStaticText()`，規則 25 守它落在白名單內。 */
  effect: string;
  /** 官方資料表的「內部ID」欄（`snake`／`royal`…）。 */
  gameId: string;
  /** `data/boss-icons/` 底下來源 PNG 的內容 sha256 前 12 碼。 */
  icon: string;
  /** 一般怪物或首領；`/boss` 靠它與 `difficulty` 分成四組，規則 25 守它只有兩個合法值。 */
  kind: MonsterKind;
  /** 圖鑑難度；`/boss` 靠它與 `kind` 分組，規則 25 守它只有三個合法值。 */
  difficulty: BossDifficulty;
}

/**
 * 裂縫效果的階級（客戶端 `TacticsEffectTable.TacticGrade`）。
 *
 * 這是遊戲自己的分類軸（`sort_type_grade`），也是 `/rift-shop` 的分組與篩選依據。
 * 顯示時後面接「階級」二字（一般階級／稀有階級／傳說階級，取自客戶端成就文案
 * `archievement_desc_Tactics*BuyAccum`）——那兩個字是版面不是資料，所以不寫進正本。
 */
export type RiftShopGrade = '一般' | '稀有' | '傳說';

/** 裂縫效果可出現的模式（客戶端 `TacticsEffectTable.StoreModes`：CoopHard／CoopHell／Arena）。 */
export type RiftShopMode = 'coopHard' | 'coopHell' | 'arena';

/**
 * 裂縫商店的一條效果（`data/rift-shop.json` 的一筆）。
 *
 * 「裂縫商店」是**合作困難、地獄（Beta）與競技場**的局內商店，用擊殺首領（合作模式還有 SP 魔像）掉落的討伐硬幣兌換。
 * 這批效果在客戶端 `TacticsEffectTable` 裡跟戰術同表，靠 `Store === True` 區分：
 *
 * - `Use === True` 的是每波輪替池 ＝ `data/tactics.json`（`/tactic`）。
 * - `Store === True` 且 `StoreModes` 含 CoopHard 或 CoopHell 的列是商店池 ＝ 這一份（`/rift-shop`）。
 *   只出現在 Arena 的不收：競技場商店是遊戲外商品。
 * - 兩者**互斥且不重疊**：`CoopHardWaveTable.CoopTacticsIndex` 引用到的 44 個 index
 *   沒有一個是 `Store === True`。
 *
 * ⚠️ **不要因為同表就併進 `data/tactics.json`**：這邊的軸是階級／討伐硬幣，那邊是
 * 階段／適用模式，兩套欄位沒有交集，合併只會讓兩頁的篩選各自壞掉一半。
 */
export interface RiftShopEffect {
  /** 客戶端 `TacticsEffectTable.Index`（72–126）。玩家拿本站對照官方表的鍵之一。 */
  id: string;
  /**
   * 效果名稱。⚠️ **不唯一**：同名的三筆是同一個效果的三個檔位（強化彈的一般／稀有／傳說），
   * 靠 `grade` 區分。規則 27(j) 守「同名的多筆階級必須互異」。
   */
  name: string;
  grade: RiftShopGrade;
  /** 兌換價（討伐硬幣）。傳說階級有 100 與 200 兩種，其餘階級各只有一種。 */
  cost: number;
  /**
   * 出現權重（客戶端 `Weight`）。同階級內是等權，權重只用來區分階級之間的稀有度
   * （一般 30／稀有 20／傳說 10），所以規則 27(i) 守「同一階級的 weight 必須一致」。
   */
  weight: number;
  /** 效果全文，`Local_Desc` 代入 `Value_0..3` 後的結果。這 61 條一個 `#標記` 都沒有。 */
  effect: string;
  /** 客戶端 `TacticsKind`（`FieldAttackUpLow`…）。同 `Tactic.gameId` 的角色。 */
  gameId: string;
  /**
   * `data/rift-shop-icons/` 底下來源 PNG 的內容 sha256 前 12 碼。
   *
   * ⚠️ **這一份是多對一：39 張圖 ↔ 61 筆。** 客戶端只給 `*Low` 畫圖，`*Mid`／`*High`
   * 沒有自己的 sprite——同一個效果的三個檔位在遊戲裡本來就是同一張圖。所以規則 27 用
   * `sharedIconKey`（`riftIconGroup`：`gameId` 去掉 Low／Mid／High）放行**同組之間**的共用，跨組共用仍然是錯（規則 27(g)）。
   */
  icon: string;
  /** 可出現的模式（`StoreModes`，Arena → `arena`）；規則 27 守非空、只含合法值、不重複。 */
  modes: RiftShopMode[];
  /** 突變數值（`MutationCost`），只在地獄出現的卡以它計價；規則 27 守非 0 整數。 */
  mutation?: number;
}

/**
 * 一種神器（`data/relics.json` 的一筆，`/relic`）。遊戲 1.2.0 新增的局外養成系統。
 *
 * 來源是客戶端 `RelicTable`（30 列）＋ `localization.json` 的 `zh-tw`。
 */
export interface Relic {
  /** 客戶端 `RelicTable.Id`（＝ `eRelicKind` 的值，1–30）。遊戲內一覽也照這個順序排。 */
  id: string;
  name: string;
  /**
   * 效果樣板。`{0}`／`{1}` 依序對 `values[0]`／`values[1]`，單位（`%`、`秒`、`倍`）寫在樣板裡。
   * 客戶端描述裡綠字的「下一級增量」提示已剝掉——逐級值在 `values`。
   */
  effect: string;
  /**
   * 每個佔位的逐級**絕對值**（索引 0 ＝ 1 級）。客戶端 `Value`／`Value2` 存的是「1 級值＋每級增量」，
   * 遊戲用 `TableBridge.GetRelicCumulativeValue` 累加；這裡已經加好。
   * ⚠️ 不一定遞增：擊殺計數器是「每擊殺 N 隻」，N 隨等級往下降。
   */
  values: number[][];
  /**
   * 逐級表每一欄的欄名，跟 `values` 一一對應。**有兩組以上數值時必填、只有一組時不寫**
   * （一組時欄名就是「數值」）。客戶端沒有這種字串，是照效果句的語意取的。
   */
  valueLabels?: string[];
  /** 客戶端 `RelicKind`（`OldWallet`…）。對新版資料表的 join key。 */
  gameId: string;
  /**
   * `data/relic-icons/` 底下來源 PNG 的內容 sha256 前 12 碼。
   * ⚠️ sprite 檔名的編號不等於 `id`：客戶端 `IconResources` 的對照表把 15 與 25 交叉配。
   */
  icon: string;
}

/**
 * 神器共用的等級資料（`data/relic-levels.json`）。30 種神器的升級花費在客戶端表裡完全相同，所以只存一份。
 */
export interface RelicLevels {
  /** 解鎖神器系統要的累積擊殺數（`ContentOpenTable` 的 `RELIC`）。 */
  unlockKills: number;
  /** 升到第 i+1 級要消耗的同名神器數（索引 0 ＝ 1 級 ＝ 0）。 */
  pieces: number[];
  /** 升到第 i+1 級要的金幣（索引 0 ＝ 0）。 */
  gold: number[];
  /** 收藏等級每幾級算一段。 */
  critStep: number;
  /**
   * 每一段加的暴擊傷害（%）。第 i 筆在神器總等級達到 `(i+1) × critStep` 時生效，逐段累加
   * （`TableBridge.GetRelicCriticalDamagePer`）。
   */
  critDamage: number[];
}

/** 一筆獎勵：哪一種貨幣、幾個（`data/relic-crystal.json`）。種類清單在 `src/lib/relic.ts` 的 `RELIC_GOODS`。 */
export interface RelicReward {
  goods: 'crystal' | 'gold';
  amount: number;
}

/**
 * 裂縫結晶（神器抽取貨幣）的兩個來源（`data/relic-crystal.json`，`/relic`）。
 * 來自客戶端 `Eye7PotTable`／`RelicPassTable`。
 */
export interface RelicCrystal {
  /** 覺醒之甕：累積覺醒點數領獎。 */
  pot: {
    /** `points` 是**累計**門檻（由小到大），不是每一檔各自要的量。 */
    tiers: ({ points: number } & RelicReward)[];
    /** 最後一檔之後，每再累積這麼多點領一次 `repeatReward`。 */
    repeatPoints: number;
    repeatReward: RelicReward;
  };
  /** 神器通行證：`free` 是免費獎勵，`paid` 是購買通行證後多拿的那一份。 */
  pass: { id: string; mission: string; free: RelicReward; paid: RelicReward }[];
}

/** 賽季（`data/seasons.json`，`/season`）。來自客戶端 `EraTable`，不是每月一期的骰子通行證。 */
export interface Seasons {
  /** 開放賽季要的累積擊殺數（`ContentOpenTable` 的 `ERA`）。 */
  unlockKills: number;
  /** 由舊到新；`period` 兩端都寫到時刻，各季同一個 `tz`（規則 34）。 */
  eras: { id: string; name: string; period: NonNullable<GameEvent['period']> }[];
}

/**
 * 一場期間限定活動（`data/events.json` 的一筆，`/events`）。
 *
 * 資料來自客戶端那一版的活動資料表（中秋是 `ChuseokBoardTable`／`ChuseokMarketTable`／
 * `ChuseokShopFreeTable`／`ChoseokLapRewardTable`；探索賓果是 `BingoEvent*` 那一族、裂縫大掃除是 `RiftSweepEvent*`／`KillRace*`、神祕挖掘是 `MysteryDigEvent*`、幸運盒馬戲團是 `LuckyBoxEvent*`、里克的研究所是 `CoinConnectEvent*`、魯道夫快遞是 `FlightEvent*`），名稱一律取 `localization.json` 的
 * `zh-tw`（官方繁中），不自己翻譯。
 *
 * ⚠️ **內容欄位刻意是通用的 `sections`（標題＋欄名＋列），不是「盤面」「商店」這種具名欄位。**
 * 每一場活動的玩法都不一樣（中秋是雙六盤面＋兌換所，下一場可能什麼都不是），具名欄位等於
 * 每加一場活動就要改一次型別、規則與版面；通用表格讓新活動只加資料。代價是版面不知道每一欄
 * 的語意、沒辦法為特定欄位做排序或篩選——這一頁是「看資料」不是「查資料」，可以接受。
 */
export interface GameEvent {
  /** 活動識別碼（`chuseok-2026`）。也是頁面上的錨點 id。 */
  id: string;
  /** 活動名稱（客戶端 `event_*_title` 的 zh-tw）。 */
  name: string;
  /**
   * **內含這場活動的客戶端版本**，不是活動的舉辦版本。
   *
   * ⚠️ 兩者不是同一件事：解包只看得到「這一版客戶端帶著這些表」，活動實際什麼時候開、
   * 什麼時候關是伺服器控的。
   */
  version: string;
  /**
   * 活動檔期。來源看活動：有排程表的就讀表（探索賓果的 `BingoEventScheduleTable` 帶
   * `Begin`／`Finish`），沒有的（中秋）由伺服器控，要靠玩家在遊戲裡實測。
   *
   * `tz` 必填（`UTC+9` 這種寫法），畫面上跟著時間一起印：讀者大多在 UTC+8，沒標時區的
   * 「23:59」會被讀成自己的 23:59，最後一小時要換的東西就換不到了。
   *
   * ⚠️ **表裡沒有、也沒有實測來源就寫 `null`**，不要為了填滿它去猜一個日期——猜來的跟查證過的
   * 在畫面上長得一模一樣。實測來的檔期放在產生器的「人工補充」區塊，重跑不會把它洗掉；
   * 從表讀的每次重跑都重算。
   */
  period: { begin: string; finish: string; tz: string } | null;
  /**
   * 遊戲內實機畫面（`public/events/` 底下的檔名）。客戶端的 sprite 拆得出零件，拆不出
   * 「這些零件在畫面上長怎樣」——那只能靠玩家拍。選填：沒有截圖的活動就整個欄位省略。
   */
  screenshots?: EventShot[];
  /** 一段話介紹，由客戶端的活動說明（`event_*_guide_*`）接起來。 */
  summary: string;
  /** 這場活動的專屬貨幣；沒有專屬貨幣的兌換券活動列它發的資源。 */
  currencies: EventCurrency[];
  /**
   * ⚠️ **資料出處與上游矛盾的註記刻意不上站**（Yuki 2026-09-21）：那是維護者資訊，畫面上
   * 只印查得到的事實（檔期印日期、不印「誰在哪天實測的」）。理由與來源留在產生腳本與 CLAUDE.md。
   */
  sections: EventSection[];
}

export interface EventShot {
  /** `public/events/` 底下的檔名（含副檔名）。規則 29(j) 驗它真的存在。 */
  file: string;
  /** 圖說，也是 `alt`——截圖是內容不是裝飾，空的 alt 等於這張圖對讀屏使用者不存在。 */
  caption: string;
  /**
   * 圖檔的實際像素尺寸，**由產生腳本從檔案讀出來寫進來的，不要手填**。
   *
   * ⚠️ 版面不可以寫死一組數字（/code-review 2026-09-21）：`<img width/height>` 的用途是讓
   * 瀏覽器在圖載完之前先把位置空出來，寫錯比不寫更糟——先用錯的長寬比佔位、載完再跳一次。
   * 現在兩張剛好都是 554×1200，下一張橫式截圖就會踩到。
   */
  width: number;
  height: number;
}

export interface EventCurrency {
  /** 貨幣圖的種類，必須是 `src/lib/events.ts` 的 `EVENT_ICON_KINDS` 之一（規則 29 守）。 */
  kind: string;
  /** 全名，含遊戲自己標的年份（「滿月硬幣(2026)」）。表格內用的是剝掉年份的簡稱。 */
  name: string;
  /** 取得方式或用途（客戶端 `goods_*_desc` 的 zh-tw）。 */
  note: string;
}

export interface EventSection {
  title: string;
  /** 這一段的說明，選填。 */
  note?: string;
  columns: string[];
  /** 每一列的格數必須等於 `columns.length`（規則 29 守）。 */
  rows: EventCell[][];
}

/** 一格：純文字，或「貨幣圖＋文字」。 */
export type EventCell = string | { icon: string; text: string };

/**
 * 獎勵頁的資料正本（`data/rewards.json`）。
 *
 * 正式獎勵資料：門檻類與分組成就共用 grant，進度模型各自獨立。
 */
export interface RewardCatalog {
  /** 目前資料是否已經由可靠來源核對。sample 一定要在畫面上明示，不能看起來像正式數值。 */
  status: 'sample' | 'official';
  note: string;
  modes: RewardMode[];
  /** 可重複取得的唯讀參考，刻意不屬於有進度的 modes。 */
  repeatable?: RewardRepeatable;
}

export interface RewardReferenceSection {
  id: string;
  title: string;
  metricLabel: string;
  note?: string;
  /** 依門檻對應的查閱圖，不是可領取獎勵。 */
  tierImages?: Record<string, { src: string; alt: string; width: number; height: number }>;
  tiers: RewardTier[];
}

/** 用貨幣換資源的固定商店（競技場商店）。每件的價格都是同一種貨幣（`priceKind`）。 */
export interface RewardShopSection {
  id: string;
  title: string;
  note?: string;
  /** 計價貨幣，`currencyIconDetails()` 查得到的種類。 */
  priceKind: string;
  items: RewardShopItem[];
}

export interface RewardShopItem {
  id: string;
  reward: RewardCurrencyGrant;
  price: number;
  /** 每週可買幾次。 */
  weeklyLimit: number;
}

export interface RewardRepeatable {
  id: string;
  name: string;
  sections: RewardReferenceSection[];
  shop?: RewardShopSection;
  dailyTasks: {
    tasks: RewardTask[];
    totalPoints: number;
    rewards: RewardReferenceSection;
  };
}

export interface RewardThresholdMode {
  kind: 'threshold';
  id: string;
  name: string;
  requirementLabel: string;
  tiers: RewardTier[];
  /** 只讀的任務點數參考資料；不參與 reward progress 或 localStorage。 */
  taskDays?: RewardTaskDay[];
}

export interface RewardTaskDay {
  day: number;
  totalPoints: number;
  tasks: RewardTask[];
}

export interface RewardTask {
  id: string;
  name: string;
  requirement: number;
  points: number;
}

export interface RewardAchievementMode {
  kind: 'achievement';
  id: string;
  name: string;
  groups: RewardAchievementGroup[];
}

export interface RewardAchievementGroup {
  /** 主表沒有官方 group ID；以工作表內唯一的成就名稱作為進度 key。 */
  id: string;
  name: string;
  stages: RewardAchievementStage[];
}

export interface RewardAchievementStage {
  id: string;
  stage: number;
  requirement: number;
  rewards: RewardGrant[];
}

export type RewardMode = RewardThresholdMode | RewardAchievementMode;

export interface RewardTier {
  id: string;
  requirement: number;
  rewards: RewardGrant[];
}

/**
 * 貨幣獎勵只存 registry kind；名稱與圖檔由 `cost-html.ts` 的單一 registry 解析。
 */
export interface RewardCurrencyGrant {
  type: 'currency';
  kind: string;
  amount: number;
}

/**
 * 收藏類獎勵。icon 僅用於來源已確認的完整單品圖；缺圖保留文字 fallback。
 * collectible 是分類仍待裁決的特殊物品，不強迫歸為骰子或造型。
 */
export interface RewardCollectibleGrant {
  type: 'emote' | 'cosmetic' | 'dice' | 'collectible';
  /** 外觀的語意分類，用於摘要排序；不依顯示名稱猜類型。 */
  subtype?: 'dice-skin' | 'banner' | 'avatar' | 'frame';
  itemId: string;
  label: string;
  amount: number;
  assetStatus?: 'pending' | 'ready';
  icon?: string;
  /** 已核對的骰子節點，圖片由既有 dice3 registry 解析。 */
  nodeId?: string;
  /** 對來源分類尚待人工裁決的紀錄。 */
  classificationNote?: string;
}

export type RewardGrant = RewardCurrencyGrant | RewardCollectibleGrant;
