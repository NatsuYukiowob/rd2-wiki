import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildHomeTree } from '../../src/lib/home-tree';
import { computeSelection } from '../../src/lib/selection';
import type { PassiveUpgradeCost, TreeData } from '../../src/lib/types';
import { readTree } from '../helpers/read-tree';

const data = readTree();
const tables: PassiveUpgradeCost = JSON.parse(readFileSync('data/passive-upgrade-cost.json', 'utf8'));
// 首頁示範的那一條；鏈的內容由 selection.test.ts 守，這裡只拿它當「一條跨好幾層的真鏈」。
const chain = computeSelection('2004', data, tables).chain;

const segments = (d: string): number => (d.match(/M/g) ?? []).length;
const points = (d: string): [number, number][] =>
  [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
const withData = (patch: (d: TreeData) => void): TreeData => {
  const copy = structuredClone(data);
  patch(copy);
  return copy;
};

describe('buildHomeTree（首頁的骰子樹縮圖）', () => {
  const tree = buildHomeTree(data, chain);
  const nodes = tree.groups.flatMap(g => g.nodes);

  it('每顆節點都畫、一顆不多，五個分支各一組且順序固定', () => {
    expect(nodes).toHaveLength(data.nodes.length);
    expect(tree.groups.map(g => g.branch)).toEqual(['nature', 'engineering', 'magic', 'order', 'chaos']);
    for (const g of tree.groups) {
      expect(g.nodes, g.branch).toHaveLength(data.nodes.filter(n => n.branch === g.branch).length);
    }
  });

  it('線段＝全部的邊＋樞紐到起手骰的放射線（放射線不在 edges 裡，漏畫的話五個分支各自飄著）', () => {
    expect(data.meta.center, '真資料應該有樞紐（正向控制）').not.toBeNull();
    expect(segments(tree.dim) + segments(tree.lit)).toBe(data.edges.length + data.meta.center!.links.length);
  });

  it('亮起來的只有兩端都在前置鏈上的邊，亮的節點數＝鏈的大小；樞紐的放射線不亮（/tree 選了節點時樞紐是淡掉的）', () => {
    const litEdges = data.edges.filter(([a, b]) => chain.has(a) && chain.has(b)).length;
    expect(litEdges, '示範鏈至少要有幾條邊（正向控制）').toBeGreaterThan(3);
    expect(data.meta.center!.links.some(id => chain.has(id)), '鏈一路追到起手骰（正向控制：放射線有機會被誤點亮）').toBe(true);
    expect(segments(tree.lit)).toBe(litEdges);
    expect(nodes.filter(n => n.lit)).toHaveLength(chain.size);
  });

  it('方塊只給骰子，其餘是圓', () => {
    expect(nodes.filter(n => n.square)).toHaveLength(data.nodes.filter(n => n.type === 'dice').length);
  });

  it('座標都是整數，而且連同半徑都落在 viewBox 裡', () => {
    const [minX, minY, w, h] = tree.viewBox.split(' ').map(Number) as [number, number, number, number];
    expect([minX, minY, w, h].every(Number.isInteger)).toBe(true);
    for (const n of nodes) {
      expect(Number.isInteger(n.x) && Number.isInteger(n.y), `${n.x},${n.y}`).toBe(true);
      expect(n.x - n.r).toBeGreaterThanOrEqual(minX);
      expect(n.x + n.r).toBeLessThanOrEqual(minX + w);
      expect(n.y - n.r).toBeGreaterThanOrEqual(minY);
      expect(n.y + n.r).toBeLessThanOrEqual(minY + h);
    }
    for (const [x, y] of points(tree.dim + tree.lit)) {
      expect(Number.isInteger(x) && Number.isInteger(y), `${x},${y}`).toBe(true);
    }
  });

  it('viewBox 跟著節點走，不是寫死的：把一顆節點推到右緣，右邊界跟著變大', () => {
    const right = (t: { viewBox: string }): number => {
      const [minX, , w] = t.viewBox.split(' ').map(Number) as [number, number, number, number];
      return minX + w;
    };
    const moved = buildHomeTree(withData(d => { d.nodes[0]!.x = 1990; }), chain);
    expect(right(moved)).toBeGreaterThan(right(tree));
  });

  it('沒有樞紐的資料：不畫樞紐也不畫放射線，其餘照畫', () => {
    const t = buildHomeTree(withData(d => { d.meta.center = null; }), chain);
    expect(t.hub).toBeNull();
    expect(segments(t.dim) + segments(t.lit)).toBe(data.edges.length);
    expect(t.groups.flatMap(g => g.nodes)).toHaveLength(data.nodes.length);
  });

  it('空的前置鏈：沒有亮邊、沒有亮的節點', () => {
    const t = buildHomeTree(data, new Set());
    expect(t.lit).toBe('');
    expect(segments(t.dim)).toBe(data.edges.length + data.meta.center!.links.length);
    expect(t.groups.flatMap(g => g.nodes).some(n => n.lit)).toBe(false);
  });
});
