// 首頁主視覺的骰子樹縮圖：建置期把樹的資料換算成一張 inline SVG 要的幾何。
//
// 為什麼不放截圖：資料一改（遊戲改版加節點）縮圖就跟著變，不必有人記得重拍。
// 為什麼不重用畫布的 scene：那邊每顆節點要圖示、標籤、命中框；這裡只要「形狀看得出是那棵樹」，
// 一顆節點一個色點，整張圖幾 KB。
import type { Branch, NodeType, TreeData } from './types';

export interface HomeTreeNode { x: number; y: number; r: number; square: boolean; lit: boolean }
export interface HomeTree {
  /** `minX minY 寬 高`：節點（含半徑）與樞紐的外接框再留一圈邊距，不寫死。 */
  viewBox: string;
  /** 不在前置鏈上的線段，`M…L…` 一段接一段。 */
  dim: string;
  /** 兩端都在前置鏈上的線段；一條都沒有就是空字串（呼叫端不要輸出空的 `<path>`）。 */
  lit: string;
  /** 樞紐不會亮：`/tree` 選了節點時樞紐與它的放射線是淡掉的，縮圖照著畫。 */
  hub: { x: number; y: number; r: number } | null;
  groups: { branch: Branch; nodes: HomeTreeNode[] }[];
}

const BRANCHES: readonly Branch[] = ['nature', 'engineering', 'magic', 'order', 'chaos'];
// 縮圖上的半徑（畫布單位）。跟節點的實際顯示尺寸無關：縮到幾百 px 寬時，照實際比例畫的符文
// 只剩一兩個像素，所以小節點刻意畫大、骰子刻意畫成方塊，讓「骰子串著強化」的結構讀得出來。
const RADIUS: Record<NodeType, number> = { dice: 19, rune: 8, passive: 11, support: 12 };
const HUB_RADIUS = 30;
const PAD = 24;

export function buildHomeTree(data: TreeData, chain: ReadonlySet<string>): HomeTree {
  const at = new Map(data.nodes.map(n => [n.id, { x: Math.round(n.x), y: Math.round(n.y) }]));
  const center = data.meta.center;
  const hubAt = center && { x: Math.round(center.x), y: Math.round(center.y) };

  let dim = '';
  let lit = '';
  const line = (a: { x: number; y: number }, b: { x: number; y: number }, on: boolean): void => {
    const d = `M${a.x} ${a.y}L${b.x} ${b.y}`;
    if (on) lit += d; else dim += d;
  };
  // 樞紐到起手骰的放射線不在 edges 裡（樞紐不是節點），漏了這段五個分支會各自飄著。
  // 放射線一律不亮——前置鏈止於起手骰，樞紐不是鏈的一部分（painter.ts 也是這樣畫）。
  if (center && hubAt) {
    for (const id of center.links) {
      const to = at.get(id);
      if (to) line(hubAt, to, false);
    }
  }
  for (const [from, to] of data.edges) {
    const a = at.get(from);
    const b = at.get(to);
    if (a && b) line(a, b, chain.has(from) && chain.has(to));
  }

  const groups = BRANCHES.map(branch => ({
    branch,
    nodes: data.nodes.filter(n => n.branch === branch).map(n => ({
      ...at.get(n.id)!, r: RADIUS[n.type], square: n.type === 'dice', lit: chain.has(n.id),
    })),
  }));
  const hub = hubAt ? { ...hubAt, r: HUB_RADIUS } : null;

  const marks = [...groups.flatMap(g => g.nodes), ...(hub ? [hub] : [])];
  const minX = Math.min(...marks.map(m => m.x - m.r)) - PAD;
  const minY = Math.min(...marks.map(m => m.y - m.r)) - PAD;
  const maxX = Math.max(...marks.map(m => m.x + m.r)) + PAD;
  const maxY = Math.max(...marks.map(m => m.y + m.r)) + PAD;
  return { viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`, dim, lit, hub, groups };
}
