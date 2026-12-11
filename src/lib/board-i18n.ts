// `/board` 的執行期字串（瀏覽器腳本與 board 相關 lib 組出來的句子、標籤、aria-label、播報）。
// 只被 board 的腳本與 lib 引用，所以只會進 board 那一包；英文稍後再補（`en` 目前是空的，缺的鍵退回繁中）。
// 字典值是純文字，變數用 `{name}` 代入；全形標點與空白逐字照舊，不要順手改。
// ⚠️ 這支會被瀏覽器載入：不要 import JSON 或任何重的東西。
import type { Lang } from './i18n.js';

const zh = {
  // 兩盤的稱呼
  'board.mine': '我的盤',
  'board.partner': '隊友盤',
  'board.partnerSay': '隊友盤：',
  'prefix.partner': '隊友',
  // 局外加成模式
  'mode.note.none': '未含骰子樹（符文／被動）加成',
  'mode.note.sim': '局外加成：我的 /sim 存檔',
  'mode.note.max': '局外加成：全部練滿',
  'mode.name.none': '不含',
  'mode.name.sim': '我的 /sim',
  'mode.name.max': '全滿',
  'mode.say': '局外加成：{mode}',
  'mode.nosave': '沒有找到 /sim 的存檔',
  'card.noteCoop': '；未含合作限定的局內規則',
  'card.noteBoard': '；含盤面加成',
  'card.title': '{name} · {pips} 骰點 · 強化 Lv.{level}',
  'detail.nothingNone': '局外加成設為「不含」',
  'detail.nothing': '這顆骰子沒有局外加成',
  'detail.bulletActual': '子彈實際',
  // 工具列播報
  'say.pickSlot': '第 {slot} 槽選擇 {name}',
  'say.boardClearedCoop': '兩盤骰盤已清空',
  'say.boardCleared': '骰盤已清空',
  'say.pipsHidden': '已隱藏星數',
  'say.pipsShown': '已顯示星數',
  'say.shareFail': '分享圖產生失敗',
  'say.shareOk': '分享圖已產生',
  'say.toCoop': '切換到合作模式，已加入隊友的骰盤',
  'say.toVersus': '切換到對戰模式',
  // 一盤內的 aria-label 與播報
  'side.slotFilled': '{prefix}第 {slot} 槽，{name} {pips} 骰點，Enter 拿起，Space 更換',
  'side.spDec': '{prefix}第 {slot} 槽{name}降低強化等級，目前 Lv.{lv}，最低 1',
  'side.spInc': '{prefix}第 {slot} 槽{name}提高強化等級，目前 Lv.{lv}，最高 {max}',
  'side.slotEmpty': '{prefix}第 {slot} 槽，尚未選擇骰子，按下選擇',
  'side.spDecEmpty': '{prefix}第 {slot} 槽降低強化等級',
  'side.spIncEmpty': '{prefix}第 {slot} 槽提高強化等級',
  'side.cellFilled': '{prefix}第 {row} 列第 {col} 格，{name} {pips} 骰點{extra}',
  'side.cellExtra': '，{spoken}，按 R 切換',
  'side.cellEmpty': '{prefix}第 {row} 列第 {col} 格，空',
  'say.spLevel': '{name}強化 Lv.{lv}，同種骰子共用',
  'say.pipsSet': '第 {slot} 槽改為 {pips} 骰點',
  'say.crossBoard': '不能把骰子搬到另一盤，骰子留在原處',
  'say.removed': '已移除一顆骰子',
  'say.placedAt': '{name} {pips} 骰點放到第 {row} 列第 {col} 格',
  'say.swapped': '兩格已交換',
  'say.pickedUp': '拿起 {name} {pips} 骰點，移到骰盤上按 Enter 放下',
  'say.droppedAt': '{name} 放到第 {row} 列第 {col} 格',
  'say.pickedUpCell': '拿起第 {row} 列第 {col} 格的骰子，移到目標格按 Enter 放下',
  'say.removedCell': '已移除第 {row} 列第 {col} 格的骰子',
  'say.dropped': '已放下',
  // 分享圖
  'export.deckPartner': '隊友的隊伍',
  'export.deckMe': '我的隊伍',
  'export.titleCoop': '我們的骰盤',
  'export.titleMe': '我的骰盤',
  // 角標（方向／齒輪二階）
  'dir.0': '朝上',
  'dir.1': '朝右',
  'dir.2': '朝下',
  'dir.3': '朝左',
  'gear.reinforce.glyph': '強',
  'gear.power.glyph': '動',
  'gear.speed.glyph': '變',
  'gear.reinforce.word': '強化齒輪',
  'gear.power.word': '動力齒輪',
  'gear.speed.word': '變速齒輪',
  'badge.dirUnsetSpoken': '方向未指定',
  'badge.dirUnsetAnnounce': '排序改為未指定',
  'badge.dirSpoken': '方向{dir}',
  'badge.dirAnnounce': '排序改為{dir}',
  'badge.gearUnsetSpoken': '種類未指定',
  'badge.gearUnsetAnnounce': '齒輪二階改為未指定',
  'badge.gearSpoken': '種類：{gear}',
  'badge.gearAnnounce': '齒輪二階改為{gear}',
  'badge.dirPending': '方向未指定，點左上角標切換',
  'badge.gearPending': '種類未指定，點左上角標切換',
  // 盤面加成明細
  'buff.where': '第 {row} 列第 {col} 格',
  'buff.dirAll': '四向',
  'buff.light': '鄰格光 ×{n}：攻速 +{v}%',
  'buff.lightCrit': '鄰格 7 點光 ×{n}：暴擊率 +{v}%',
  'buff.alignment': '排序（{where} {dir}）：攻擊 +{v}%',
  'buff.alignmentPartner': '排序（{board} {where} {dir}）：攻擊 +{v}%',
  'buff.alignmentStack': '排序疊加強化 ×{n}：攻擊 +{v}%',
  'buff.resonanceSpeed': '共鳴（{p} 骰點 ×{n}）：攻速 +{v}%',
  'buff.resonanceSpeedPartner': '共鳴（{board} {p} 骰點 ×{n}）：攻速 +{v}%',
  'buff.resonanceAttack': '三重共鳴（{p} 骰點 ×{n}）：攻擊 +{v}%',
  'buff.resonanceAttackPartner': '三重共鳴（{board} {p} 骰點 ×{n}）：攻擊 +{v}%',
  'buff.bingoRow': '陰陽橫排：攻速 +{v}%',
  'buff.bingoCol': '陰陽直排：攻擊 +{v}%',
  'buff.gear': '齒輪相連 ×{n}：攻速 +{v}%',
  'buff.gearSecond': '齒輪二階變速 ×{n}：攻速 +{v}%',
  'buff.neonCount': '霓虹啟用（盤上 {n} 顆）：子彈攻速 +{v}%',
  'buff.neonSeven': '霓虹啟用（7 骰點）：子彈攻速 +{v}%',
  // 局外加成明細的數值句
  'fx.attackPct': '攻擊 +{v}%',
  'fx.intervalPct': '攻速 +{v}%',
  'fx.bulletIntervalPct': '子彈攻速 +{v}%',
  'fx.critPct': '暴擊率 +{v}%',
  'fx.bulletMul': '子彈 ×{v}',
  'fx.bulletFlat': '子彈 +{v}',
} as const;

type BoardKey = keyof typeof zh;

const en: Partial<Record<BoardKey, string>> = {};

export const BOARD_DICT: Record<Lang, Partial<Record<BoardKey, string>>> = { 'zh-Hant': zh, en };

/** 取字串：該語言沒有的鍵退回繁中，`{x}` 換成 vars.x。 */
export function tb(lang: Lang, key: BoardKey, vars?: Record<string, string | number>): string {
  const s = BOARD_DICT[lang][key] ?? zh[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
