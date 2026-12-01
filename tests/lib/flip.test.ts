import { describe, it, expect } from 'vitest';
import { planFlip, type Box } from '../../src/lib/flip.js';

const VIEWPORT = 800;
const box = (top: number, left = 0, bottom = top + 200): Box => ({ left, top, bottom });
const plan = (before: Record<string, Box>, after: Record<string, Box>) =>
  planFlip(new Map(Object.entries(before)), new Map(Object.entries(after)), VIEWPORT);

describe('planFlip', () => {
  it('位置沒變的不動', () => {
    expect(plan({ a: box(100) }, { a: box(100) })).toEqual([]);
  });

  it('往上補位的回傳「擺回舊位置」的位移', () => {
    expect(plan({ a: box(500, 400) }, { a: box(100, 0) })).toEqual([{ key: 'a', kind: 'move', dx: 400, dy: 400 }]);
  });

  it('原本藏著、現在在視窗裡的是 enter', () => {
    expect(plan({}, { a: box(100) })).toEqual([{ key: 'a', kind: 'enter' }]);
  });

  it('原本藏著、出現在視窗外的不動', () => {
    expect(plan({}, { a: box(2000) })).toEqual([]);
  });

  it('前後都在視窗外的不動', () => {
    expect(plan({ a: box(3000) }, { a: box(2000) })).toEqual([]);
  });

  it('從視窗裡被擠出去的要滑出去', () => {
    expect(plan({ a: box(600) }, { a: box(1400) })).toEqual([{ key: 'a', kind: 'move', dx: 0, dy: -800 }]);
  });

  it('從視窗外補進來的要滑進來', () => {
    expect(plan({ a: box(1200) }, { a: box(300) })).toEqual([{ key: 'a', kind: 'move', dx: 0, dy: 900 }]);
  });

  it('被篩掉的不回傳', () => {
    expect(plan({ a: box(100) }, {})).toEqual([]);
  });

  it('剛好貼邊算視窗外', () => {
    expect(plan({ a: box(-200, 0, 0) }, { a: box(800, 0, 1000) })).toEqual([]);
  });
});
