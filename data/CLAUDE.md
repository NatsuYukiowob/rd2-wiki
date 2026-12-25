# data/：資料來源、對帳與各資料檔的匯入裁決

動 `data/` 底下任何檔案（尤其是拿新版遊戲資料來對帳、重產資料檔）之前讀這份。
各資料檔的欄位語意在 `src/lib/types.ts` 的型別註解，守門規則在 `tools/validate.ts`。

## 上游：遊戲客戶端解包表

決策：**客戶端解包表 > 手填 xlsx**（不要因為 xlsx 還是舊值就改回去）。

- 從 Android 客戶端（`split_base_assets.apk`）用 UnityPy 讀 `assets/bin/Data` 的 `*Table` TextAsset——每張表有
  CSV 源檔＋編譯二進位兩份，取 CSV；表頭三列＝註解／欄名／型別，資料從第 4 列起。文字在 `localization_text`
  （1.2.1 起 `ko,en,ja,zh-tw,de,fr,ru,pt,es` 九欄；`data/locales/<語言>/` 的譯文從對應欄產生，見規則 35）。解包工具、解出的 CSV、各產生腳本**不進版控**（維護者本機）。
- **對照鍵**：節點 id ＝ `DiceTreeNodeTable.Id`；成本 ＝ `RankUpGoldArr[0]`／`RankUpGoodsArr[0]`（`RankUpGoodsType`：
  `NODE_STONE` 核心、`CORE_SOLAR` 太陽核心、`CORE_GEAR_SECOND` 齒輪二階核心、`CORE_EXTREME` 極限核心、`CORE_TRANSMUTE` 無限冶煉核心、`CORE_PANIC` 大恐慌核心）；骰子 ＝ `DefenderTable` 第 KindId 列；
  符文 ＝ `RuneTable.Id`；被動 ＝ `PlayerPassiveTable` 第 KindId 列。
  ⚠️ **等級上限不是 `RankUpGoldArr` 的長度**（上游一律補滿 50 格），骰子符文的上限在 `RuneTable.MaxRank`。
- **SVG 座標 ＝ `(1000 + 0.2·x, 850 − 0.2·y)`**（`Position` 欄）。刻意不吻合表格的節點：`1407`（版面調整）、
  `1601`（比表格再往下 30，讓出骰子標籤）、`2503`／`2603`（一起往上 20，否則標籤壓到 `2303`）、`3405`（比表格左 20、上 20，否則標籤壓到 `3205` 的標籤）、
  `3605`（比表格再往左 10，讓出 `3505` 的骰子標籤）、`2307`（比表格往下 20，否則 `2207` 的標籤壓到它的圖示）、
  `5010`（比表格往上 10，否則骰子標籤壓到 `5210`）、`5310`（往下 20，讓出 `5210` 的標籤、避開 `5410` 的標籤）、
  `1206`（往左 30，否則跟 `1006` 的骰子標籤互壓）、`1306`（往左 30、往下 10，讓出 `1103` 的標籤，且不壓到 `1206` 的圖示）、
  `5114`（往下 5，讓出 `5109` 的標籤）、`5306`（往上 10，否則它的標籤壓到 `5006`）、
  `4204`（往下 20，否則 `4004` 的骰子標籤壓到它的圖示；這一塊擠不出零重疊，剩下的是符文自己的 hover 標籤）、
  `3106`（往下 15，否則 `3007` 的骰子標籤壓到它的圖示）、`3607`（往右 20，讓出 `3507` 的骰子標籤；煉金那一塊剩下的是符文自己的 hover 標籤）、
  `5502`（往右 10、往下 20）與 `5115`（往下 25）：`5502` 的骰子標籤在表格座標會壓到 `3001` 與 `5115` 的圖示；剩下的是 `5402` 自己的 hover 標籤。
  量的時候三種都要算：標籤壓圖示、標籤互壓（標籤外框加上描邊 `lineWidth 3`）、圖示互壓。
  量重疊要用畫布的字（`700 12px` world 單位，`theme.labelPx`），預覽 SVG 的字比較小、會低估。
  已知且接受：`3305` 的標籤左緣擦進 `3505` 圖框右下約 2.5（落在圖檔的透明邊，畫面看不出來；要避開得把 `3505` 移 40 以上）。其餘一律照表格。
- ⚠️ **客戶端描述是樣板不是成品**：`{0}`／`{1}` 用 `Value1`／`Value1_RankAdd` 填、`<tag>X</tag>` 換成 `#關鍵字`、
  `<color>`／`<u>` 剝掉。三類差異**不是遊戲改了**：(a) 樣板沒放成長佔位（`盛開`／`末日宣言`），正本保留
  `(+每級)` 讓規則 17 算得出來；(b) 負值成長印成 `-0.5秒(+-0.2秒)`，正本維持 `0.5秒(+0.2秒)`；(c) 值在別張表
  （`蔑視弱者` 的 30／100）。判「真變動」要**三向比對**：上一版上游 ≠ 新版客戶端才算；wiki ≠ 客戶端但舊上游 ＝ wiki 的是本站自己的正規化。
- ⚠️ **sprite 名稱與譯名對得起來不等於它就是那個東西的圖**（活動貨幣挑錯過一次）。拿不到 UI 綁定時標成推測並找實機截圖對。

## 正本刻意跟上游不一致的格子（對帳時會顯示成差異，不要改回去）

- 5403：上游 `（最多100疊加）`（全形）→ 正本 `(最多100疊加)`（半形，全站一致）。
- 4207：上游 `5% (+0.5%)`（中間有空格）→ 正本 `5%(+0.5%)`（全站成長值不留空格）。
- **以客戶端表為準、xlsx 仍是舊值的格子**：`nodes.json` 的 4307／4407／5304／5403／5404 解鎖成本與 2201 描述、
  `maxlevel-official.json` 的 D2000、`dice-stats.json` 的 D206／D407 攻擊力，D004／D005／D104／D107／D200 首領額外傷害／
  D201／D202／D208×2／D302／D306／D402／D406 的技能四檔。對帳時拿 `DefenderTable`／`DefenderSkillTable`／
  `ProjectileAbilityTable`／`DiceTreeNodeTable`／`RuneTable` 對。
- 決策：`2009`／`5001` 描述末尾 xlsx 加註的數字保留。
- 決策：關鍵字「治煉」（`TRANSMUTE_CIRCLE`，`3507`／`3607` 的描述）照上游原字，不要改成「冶煉」：客戶端標籤與官方商店頁都寫「治煉」，骰子、核心、`TRANSMUTE_TIER`「冶煉階段」才是「冶」。
- ⚠️ 判斷某格是否「仍不一致」要**把兩邊字串直接比對**，不是看上游還有沒有大括號。

## 對帳清單

- ⚠️ **`maxlevel-official.json` 的滿級值要跟 `description` 同一個 commit 進來**，只改一邊規則 17 會擋（不是誤報）。
- ⚠️ **上游只給 `nodes.json` 時要逐 `gameId` 對整份表**：肉眼 diff 只看得到「有改的」，看不到「該改沒改的」。
- ⚠️ **比對 xlsx 時「Lv.50：X」那一行要單獨剝掉再比**（技能效果欄第二行以後可能是續行也可能是滿級值）。
- 描述出現裸數字（`300`／`225%`）時確認 `parseGrowth` 沒有誤抓——它要 `基礎(+每級)` 的形狀。
- 改版時 `changelog.json` 的文字**不能用 `→`／`←`**（e2e ST4b 擋靜態頁的文字箭頭），寫成「從 X 降為 Y」。
- ⚠️ 戰術階段上游有兩列寫成 `'Final  '`（尾隨空白），**先 trim**，否則多出第六種階段。
- 階段清單有三份要一起改：`src/lib/types.ts` 的 `TacticStage`、`src/lib/tactics.ts` 的 `TACTIC_STAGES`（＝篩選鈕順序）、
  規則 24(e) 的 `stages`；E2E 是 `tests/e2e/battle.spec.ts` 的 T6。

## 超越骰子（`1501` 太陽／`2503` 齒輪二階／`3505` 極限／`3507` 無限冶煉／`5502` 大恐慌，含符文 `1601`／`2603`／`3605`／`3607`／`5602`）

- 名稱：遊戲 1.1.6 起把「神話骰子」改稱「超越骰子」（`archievement_desc_MythicDiceCount` 等 localization），站上跟著改；程式識別字 `mythic`／`MYTHIC_*` 照舊不改，`changelog.json` 舊條目保留當時的名稱。`rewards.json` 是 `tools/import-rewards.py` 從工作簿匯入的，重匯前工作簿也要改名，否則會改回「神話」。
- 解鎖除了入邊還要前置節點練到 Lv.50（`1201`／`2203`／`3205`／`3207`）→ `data/prereq-ranks.json`（上游 `NeedNode`／`NeedNodeRank`，
  規則 26），不寫進描述。登場條件寫在 `dice-stats.json` 的 `note`（客戶端 `MythicTranscendTable`）。
- 符文的逐級費用在 `passive-upgrade-cost.json` 的 `special`（金幣＋超越核心）。
- **圖示不是 `render-nodes` 產的**（在 `KEEP_ICON_IDS`，重跑時沿用原檔）。要重做圖時手工合成：節點 ＝ `DiceTree_Transcendence_on`
  等比縮到高 210 放 (8,0)，疊 `Dice_<名>2`（正面卡片版；`_3` 是 3D 版不要用）以 132/172 縮放、水平置中、y=9（LANCZOS）；
  符文 ＝ `Runenode_<名>_0` 等比縮放；`/board` 純骰子圖用 `Dice_<名>2`（`Dice_GearSecond1` 是執行期才疊齒輪的空框）。
  正本裡 `1501` 刻意仍是 `<rect>`，六角只在圖裡；不要為了配合圖改成 6 點 polygon（`shapeOf()` 判成 `'hex'`＝支援節點的形狀）。

## 各資料檔的匯入裁決（重產時照做）

| 檔 | 守門 | 要照做的裁決 |
|---|---|---|
| `upgrade-cost.json` | 規則 15 | **只適用骰子符文**（`appliesTo`／`upgradeTableApplies()` 擋）；跟 `passive-upgrade-cost.json` **不要合併** |
| `maxlevel-official.json` | 規則 17 | 鍵一定用 `gameId`（同名節點很多）；佔位符要略過不能報錯；有覆蓋率下限；`npm run validate` 必填（檔案不在就失敗） |
| `passive-upgrade-cost.json` | 規則 22（雙向） | `bands` 照官方寫法（`core` 只在 `from` 那級收一次），展開只走 `src/lib/upgrade-tiers.ts` 的 `expandTier()`，validate 與 `/sim` 共用 |
| `dice-stats.json` | 規則 23 | 見下 |
| `tactics.json`／`boss.json` | 規則 24／25 | 見下 |
| `rift-shop.json` | 規則 27 | 換圖用 `add-icon --rift-shop`（同一組檔位一起換，分組看 `gameId` 去掉 Low／Mid／High，不看名字）；來源 `TacticsEffectTable` 的 `Store === True` 且 `StoreModes` 含 CoopHard、CoopHell 或 Arena 的列；`modes` 照 `StoreModes`（Arena → `arena`），順序固定 coopHard、coopHell、arena，`mutation` 照 `MutationCost`；跟 `tactics.json`（波次候選池，見下〈`tactics.json`〉）**不要合併**；每個檔位一筆、按階級分組；困難模式的「意志」寫死在頁面、不進資料檔 |
| `relics.json`／`relic-levels.json` | 規則 32 | 來源 `RelicTable`／`RelicCriticalTable`／`ContentOpenTable`（`RELIC`）。`Value`／`Value2` 是「1 級值＋每級增量」，正本存**累加後的絕對值**（客戶端 `GetRelicCumulativeValue`）；描述樣板剝掉綠字增量提示、`{0}`／`{2}` 重新編成 `{0}`／`{1}`。30 種的升級花費相同所以只存一份（產生腳本會斷言；哪天不同了要改資料形狀）。收藏等級＝ `TotalLevel` ≤ 總等級的列加總。多組數值的欄名（`valueLabels`）客戶端沒有、是產生腳本裡人工補的，新的多數值神器要先補。⚠️ **圖示不是 `icon_relic_<10000+Id>`**：客戶端 `IconResources` 的對照表把 15 與 25 交叉配，以對照表為準；換圖用 `add-icon --relic` |
| `relic-crystal.json` | 規則 33 | 來源 `Eye7PotTable`（覺醒之甕）、`RelicPassTable`（神器通行證）、`ConstantsTable` 的 `Eye7RepeatPoint`／`Eye7RepeatRewardId`（查 `RewardTable`）。`Eye7Point` 是**累計**門檻（客戶端 `IsEye7PotRewardable` 比的是累計點數）；20 檔之後每 `Eye7RepeatPoint` 點領一次重複獎勵。獎勵種類只收金幣（GOODS 1）與裂縫結晶（GOODS 111），出現別的產生腳本會中止，要先在 `RELIC_GOODS` 登記。通行證任務句的 `{0}`＝`DoneCount`、`{1}`＝`Mission` 尾巴的等級（照字面推的）。通行證售價不在表裡，不收 |
| `seasons.json` | 規則 34 | 來源 `EraTable`＋`ContentOpenTable`（`ERA`）。⚠️ 不是 `SeasonTable`（那是每月一期的骰子通行證，繁中同樣叫「賽季N」）。表裡開始是 UTC、結束是 UTC+9，正本**一律換成 UTC+9 的牆上時間**並寫到時刻。排行榜 ID 不收 |
| `events.json` | 規則 29 | 軸是活動不是版本；內容是通用表格（`sections[].columns`＋`rows`）；只收帶專屬貨幣、並有兌換所或活動通行證的限時活動（賽季、熱門時段、付費禮包不收），以及官方公告的兌換券活動（同一則公告的其他活動併在同一頁，`currencies` 列兌換券與活動發的資源，公告的 UTC+8 換成 UTC+9）；截圖客戶端拿不到、檔期看活動（有排程表就讀表，表的開始早於該版上線時開始改照官方公告的更新時間；沒有排程表就靠實測），拿不到的放產生腳本的「人工補充」區塊，都沒有時 `period` 為 `null`，有的話連同時區（`tz`）一起寫；活動貨幣圖進 `public/currency/`、種類登記在 `src/lib/cost-html.ts` 的 `CurrencyIconKind` |
| `rewards.json` | `tests/data/rewards.test.ts`（**沒有 validate 規則**） | 由 `tools/import-rewards.py` 從本機主表匯入；**競技場連勝的代幣與競技場商店（`repeatable.shop`）主表沒有**，importer 的 `apply_arena()` 從客戶端 `ArenaRewardTable.Token`／`ArenaMarketTable` 抄成常數疊上去，改版要對表更新那幾個常數；外觀（橫幅、頭像、邊框）的名稱用遊戲內的名稱（importer 的 `OFFICIAL_LABELS`，取自客戶端 `Profile*Table`），不用主表的自取名；成就群組的 `id` 是客戶端 `AchievementsTable` 的 `ArchiveKind`（importer 的 `ACHIEVEMENT_KINDS`），主表沒有正式 ID 的兩個表情是 `emote:<名>`——**這兩種 id 是譯文的鍵，不准用中文**（`tests/lib/rewards-i18n.test.ts` 守）；收藏品圖只在 `assetStatus: 'ready'` 且有 `icon` 時用，**沒確認過的圖不要拿截圖或單層 sprite 充數**；`public/rewards/` 沒有轉檔管線，別放更大的原圖 |
| `changelog.json` | 規則 20 | 規則 20 檢查**最新一筆帶 `data` 的條目**，不是 `entries[0]` |
| `prereq-ranks.json` | 規則 26 | 同一祖先被多顆要求時取最大 rank |
| `offgame-effects.json` | 規則 28 | 由本機產生腳本從客戶端表重產，**不要手改數字**；`target` 語意見 `src/lib/offgame-calc.ts` 檔頭；決策：`conditional` 不顯示；施加者自己那一列的加值（1206／3202／4207／4208／4308）是 `statAdd` 不是 `board`；`board` target 由 `src/lib/board-buffs.ts` 消費 |
| `locales/<語言>/nodes.json`／`keywords.json`／`dice-stats.json`／`tactics.json`／`boss.json`／`rift-shop.json`／`relics.json`／`relic-crystal.json`／`seasons.json`／`rewards.json` | 規則 35 | 由本機產生器從客戶端 `localization.json` 的官方欄位產生（遊戲有的詞照遊戲譯名，不自己翻）；**手寫的只有 `unlockNote`、`dice-stats.json` 的 `notes` 與 `site_` 開頭的數值名稱、`relics.json` 的 `valueLabels`**，產生器重產時保留。戰術／怪物／裂縫商店／神器／通行證任務／賽季以 `id` 為鍵（神器效果去掉遊戲內綠字的下一級增量、重排佔位，跟 `relics.json` 同一條路；通行證任務的 `{1}` 是任務代碼裡的等級），產生器先用同一條路產繁中、跟資料檔逐筆對得上（忽略本站改過的標點）才寫英文，對不上的列出來改手寫。獎勵（`rewards.json`）的任務接客戶端 `NewbieQuestTable`（7 日旅程）／`JuniorQuestTable`（狩獵活動）／`DailyQuestTable`，以「天數＋天內順序」對齊（`rewards.json` 的任務 id 是主表列號），成就接 `AchievementsTable` 的 `ArchiveKind` 順序，收藏品接 `Profile*Table`／`DiceSkinTable`；模式名稱、門檻名稱、段落字與表情是手寫。骰子的 `label` 去掉 ` Dice`（畫布上常駐，全名會跟圖示重疊）。關鍵字寫 `#{CODE}`。遊戲改版重產繁中資料後要跟著重產，缺譯清單看 `build:data` 的輸出 |
| `unlock-exceptions.json` | 規則 18 | 布林旗標必須是真布林（`build-data` 看 truthiness）；`note` 必須是字串（面板的 `escapeHtml()` 對非字串丟例外） |

### `dice-stats.json`

1. 「目標」是 `stats` 的一員（排在攻擊速度與能力1 之間），不是另一個欄位。
2. 命名漂移視為同一項：`D004` 攻擊速度增益＝攻擊速度增益量、`D401` 吞噬範圍＝範圍、`D406` 攻擊週期＝技能冷卻時間。
3. **備註欄不可整欄照抄**：校訂記錄（判準 `/^原始.*文本/`）是給維護者的，`tests/data/dice-stats.test.ts` 釘住保留的 gameId。CI 擋不到。
4. 四檔全部用客戶端表算：`base`／`dice7 = base+6·LvAdd`／`lv15 = base+14·UpAdd`／`lv15dice7` 兩者疊加；攻擊速度另算
   （`dice7 = base÷7`）。來源欄 `DefenderTable`（Attack／AttackInterval／BossAttackPer）、`DefenderSkillTable`
   （PowerConstant／Range／CastCount／Interval／Value）、`ProjectileAbilityTable`（Value／Value2／Duration／Range／StackMax），以 `Local_*` 的 zh-tw 名對到 `label`。
   ⚠️ `Duration`／`StackMax`／`CastCount` 三種來源欄的項目是公式外推、未獨立驗證（`D002`／`D003`／`D400`／`D100`／`D102`／`D302`／`D209`），有實機截圖時優先對這幾格。
   秒單位的成長文字一律帶 `s`。
5. 官方空著的格子寫 `待實測`，不要省略（省略會被判成固定值）；**不用 CI 警告記錄**（validate 黃金樣本要求 warnings 為零），
   改由 `tests/data/dice-stats.test.ts` 逐格釘住；`tests/e2e/codex.spec.ts` 的 C7 守「待實測」不得回到畫面。
6. 四檔必須反推得出成長參數（規則 23(i)，`src/lib/dice-calc.ts` 的 `deriveParams()`，validate 與 `board.astro` 共用）。
7. `spGrowth`（客戶端 `*_UpAdd` 原值）必須等於 6. 反推的每級強化，固定項目不准寫「每強化1級」（規則 23(j)）。
8. 每一項的 `key` 是那個數值名稱在客戶端 `localization.json` 的鍵（對法同 4.：`attack`／`attackspeed`／`targetingtype` 三項固定，其餘取來源表該列的 `Local_*`），
   客戶端沒有的詞用 `site_` 開頭（規則 23(k)）。新增一項時 `key` 跟 `label` 一起寫，再重產英文譯文。

### `tactics.json`／`boss.json`

1. 每條戰術帶 `availability: { versus, coopNormal, coopHard }`，**是否可用只看它**，不從有沒有 `coop` 文本推導；
   某模式可用就必須有對應文本（規則 24(j)）。三模式都沒開的編號**整筆不落地**。
   對表的算法：`versus` ＝ `TacticsEffectTable.Use`；`coopNormal`／`coopHard` ＝ 出現在 `CoopWaveTable`／`CoopHardWaveTable`
   任一列的 `CoopTacticsIndex`，**且** `Coop === True`（所以 `Use=False` 的 `1`、`129` 照樣收）。新收的戰術（`127`／`128`／`129`）圖用同名（`TacticsKind`）sprite。
2. `69` 的三個子選項**巢狀在父戰術的 `options`**，階段與模式繼承父戰術。合作困難的開局選擇是 `129`（`AugmentHardSystem`）不是 `69`；
   `129` 的子選項不在表裡（在程式碼），逆向確認前不掛 `options`。
3. `62 炸彈狂` 照上游用 `UpgradeSPMinusPer.png`（上游欄位寫錯、沒有專屬圖），標 `dataIssue: 'upstream-icon'`。
4. Boss `1 蛇王` 的 `召喚#一般怪物` 是關鍵字標記，不是佔位符。
5. `boss.json` 是**怪物圖鑑**（1.1.3 起）：收錄範圍＝`MinionTable.CollectionUse === True` 的列，`kind` 照 `MinionType`
   （`Boss` → 首領，`Speed`／`Big`／`Hunt` → 一般怪物）、`difficulty` 照 `CollectionDifficulty`；**不要靠 `gameId` 的
   `_hard` 後綴推導難度**。一般怪物的 id 從 22 往後接，既有 `#b1`–`#b21` 錨點不動。
   圖一律用圖鑑立繪（256 級的 `Snake`…`Joker`、`<名>_Hard`、`Leon_Hard`、地獄的 `<名>_Hell`（`Thief` 的檔名是遊戲拼錯的 `Theif_Hell`；`MechaGolem`＝`Fortress_Hell`，英文名 Fortress Golem；`MutantGiant`＝`TitanGolem_Hell`，是剩下唯一一張地獄立繪的排除法推論）、`SpeedMinion`、`BigMinion`、`SPgolem`），
   不是舊的 128 扁平徽章。巨大用 `BigMinion`（1.1.3 新增，137×150；已對實機圖鑑確認），不是幾乎同圖的舊 `Big_minion`。`CollectionRewardStone`＝初次遇到該怪物時給的骰子核心數（Yuki 2026-10-04 確認），跟圖鑑內容無關，不上站。
6. 「終盤」是本站命名（客戶端 `TacticPhase` 的 `Final`，localization 沒有階段名）。
