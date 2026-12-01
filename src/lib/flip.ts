/**
 * FLIP：版面改了之後，讓東西從舊位置滑到新位置。這支只算「誰要動、怎麼動」，不碰 DOM。
 *
 * 呼叫的人量兩次位置（改動前、改動後，都是視窗座標），把結果交給 `Element.animate`：
 * `move` 先用 `translate(dx, dy)` 擺回舊位置再滑到原位，`enter` 是原本藏著的東西淡入。
 * 被拿掉的東西（在 before、不在 after）不回傳：它已經不在版面上，沒有東西可以動。
 *
 * 只挑改動前或改動後落在視窗裡的：視窗外的動了也看不見，而每多一個動畫就多一層合成。
 */
export interface Box { left: number; top: number; bottom: number }

export type FlipStep<K> =
  | { key: K; kind: 'move'; dx: number; dy: number }
  | { key: K; kind: 'enter' };

/**
 * @param before 改動前看得到的東西與它的位置（不在這張表裡＝當時是藏著的）。
 * @param after 改動後看得到的東西與它的位置。
 * @param viewportHeight 視窗高度；`bottom > 0 && top < viewportHeight` 才算落在視窗裡。
 */
export function planFlip<K>(
  before: ReadonlyMap<K, Box>, after: ReadonlyMap<K, Box>, viewportHeight: number,
): FlipStep<K>[] {
  const inView = (b: Box) => b.bottom > 0 && b.top < viewportHeight;
  const steps: FlipStep<K>[] = [];
  for (const [key, now] of after) {
    const was = before.get(key);
    if (!inView(now) && !(was && inView(was))) continue;
    if (!was) { steps.push({ key, kind: 'enter' }); continue; }
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (dx !== 0 || dy !== 0) steps.push({ key, kind: 'move', dx, dy });
  }
  return steps;
}
