import { describe, expect, it } from 'vitest';
import { evalNum } from '../src/geometry/expr';
import { resolvePoints } from '../src/geometry/points';
import { angle, distance, intersect, onPath, polygonArea, reflect, type Vec } from '../src/geometry/vec';

const close = (v: Vec, e: Vec) => {
  expect(v[0]).toBeCloseTo(e[0], 9);
  expect(v[1]).toBeCloseTo(e[1], 9);
};

describe('数値の式', () => {
  it('四則演算と値の参照', () => {
    expect(evalNum({ div: [{ sub: [{ mul: [{ param: 'a' }, 4] }, 2] }, { add: [1, 1] }] }, { a: 3 })).toBe(5);
  });
  it('0で割る式と、ない値を拒む', () => {
    expect(() => evalNum({ div: [1, 0] }, {})).toThrow('0で割って');
    expect(() => evalNum({ param: 'x' }, {})).toThrow('「x」');
  });
});

describe('点の作り方', () => {
  it('すべての種類。定義の順番は問わない', () => {
    const p = resolvePoints(
      {
        M: { along: ['A', 'B'], ratio: 0.5 },
        A: { xy: [0, 0] }, B: { xy: [4, 0] }, C: { xy: [4, { param: 'h' }] }, D: { xy: [0, 4] },
        X: { intersect: [['A', 'C'], ['B', 'D']] },
        R: { rotate: 'B', center: 'A', deg: 90 },
        F: { reflect: 'B', line: ['A', 'C'] },
        T: { translate: 'A', by: [1, 2] },
        Q: { onPath: ['A', 'B', 'C'], distance: 6 },
      },
      { h: 4 },
    );
    close(p.M!, [2, 0]);
    close(p.X!, [2, 2]);
    close(p.R!, [0, 4]);
    close(p.F!, [0, 4]);
    close(p.T!, [1, 2]);
    close(p.Q!, [4, 2]);
  });
  it('循環と、ない点を拒む', () => {
    expect(() => resolvePoints({ A: { translate: 'B', by: [0, 0] }, B: { translate: 'A', by: [0, 0] } }, {})).toThrow('循環');
    expect(() => resolvePoints({ A: { translate: 'Z', by: [0, 0] } }, {})).toThrow('「Z」');
  });
});

describe('図形の計算', () => {
  it('平行線の交点と、長さ0の折り目を拒む', () => {
    expect(() => intersect([0, 0], [1, 0], [0, 1], [5, 1])).toThrow('平行');
    expect(() => reflect([1, 1], [0, 0], [0, 0])).toThrow('折り目');
  });
  it('折れ線は両端で止まる', () => {
    close(onPath([[0, 0], [2, 0]], -1), [0, 0]);
    close(onPath([[0, 0], [2, 0]], 9), [2, 0]);
  });
  it('面積(回る向きによらない)、長さ、角度', () => {
    expect(polygonArea([[0, 0], [4, 0], [4, 3]])).toBe(6);
    expect(polygonArea([[4, 3], [4, 0], [0, 0]])).toBe(6);
    expect(distance([0, 0], [3, 4])).toBe(5);
    expect(angle([1, 0], [0, 0], [-1, 0])).toBeCloseTo(180, 9);
    expect(angle([1, 0], [0, 0], [0, -1])).toBeCloseTo(90, 9);
  });
});
