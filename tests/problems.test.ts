import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadProblems } from '../src/schema/load';
import { checkParams, parseProblem } from '../src/schema/parse';
import { buildScene, measureAt, THINKING, type Shape } from '../src/scene/scene';
import { distance, polygonArea, type Vec } from '../src/geometry/vec';
import { plainText } from '../src/text/parse';

const dir = 'content/problems';
const files = Object.fromEntries(
  readdirSync(dir).map((f) => [`${dir}/${f}`, JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as unknown]),
);
const errors: string[] = [];
const problems = loadProblems(files, (m) => errors.push(m));

/** 数字と四則演算だけの計算式を評価する。たし算・ひき算を後回しにする */
function calc(s: string): number {
  if (!/^[\d.()×÷+−]+$/.test(s)) return NaN;
  return Number(new Function(`return (${s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')})`)());
}
function pointsOf(s: Shape): Vec[] {
  switch (s.kind) {
    case 'polygon': case 'curve': return s.points;
    case 'segment': case 'dimension': return [s.from, s.to];
    case 'wire': return [...s.wire.fill, ...s.wire.visible, ...s.wire.hidden].flat();
    case 'graph': return [s.origin, s.xEnd, s.yEnd, ...s.curve];
    default: return [s.at];
  }
}
const visibleGeometry = (shapes: Shape[]) =>
  shapes.map((s) => ({ ...s, emphasized: null }));

it('すべての問題ファイルが読み込める', () => {
  expect(errors).toEqual([]);
  expect(problems).toHaveLength(Object.keys(files).length);
});

describe.each(problems.map((p) => [p.id, p] as const))('問題 %s', (_id, p) => {
  it('検算が答えと一致する(N1)', () => {
    for (const c of p.answer.checks) {
      expect(measureAt(p, c.value, checkParams(p, c))).toBeCloseTo(c.equals, 6);
    }
    const numbers = (p.answer.text.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    expect(numbers.length).toBeGreaterThan(0);
    const checked = p.answer.checks.flatMap((c) => [c.equals, ...Object.values(c.with)]);
    for (const n of numbers) expect(checked).toContain(n);
  });
  it('計算式の左右が等しい', () => {
    for (const { formula } of p.steps) {
      if (!formula) continue;
      const values = formula.split('=').map(calc);
      expect(values.length).toBeGreaterThan(1);
      for (const v of values) expect(v, formula).toBeCloseTo(values[0]!, 6);
    }
  });
  it('1ステップは80字以内(R3.6)', () => {
    for (const s of p.steps) expect(plainText(s.text).length, s.text).toBeLessThanOrEqual(80);
  });
  it('前のステップの終わりと、次のステップの始まりの図が同じ(R3.2)', () => {
    for (let i = 0; i < p.steps.length; i++) {
      expect(visibleGeometry(buildScene(p, i, 0))).toEqual(visibleGeometry(buildScene(p, i - 1, 1)));
    }
  });
  it('どの時点でも図が範囲内に収まる', () => {
    const [x0, y0, x1, y1] = p.view;
    const inView = (shapes: Shape[]) => {
      for (const s of shapes) {
        for (const [x, y] of pointsOf(s)) {
          const e = 1e-6;
          expect(x >= x0 - e && x <= x1 + e && y >= y0 - e && y <= y1 + e, `${s.id} (${x.toFixed(2)}, ${y.toFixed(2)})`).toBe(true);
        }
      }
    };
    const last = p.steps.length - 1;
    for (let i = THINKING; i <= last; i++) for (const t of [0, 0.25, 0.5, 0.75, 1]) inView(buildScene(p, i, t));
    for (const id of p.explore?.params ?? []) {
      const d = p.params[id]!;
      for (const v of [d.min!, d.max!]) inView(buildScene(p, last, 1, { overrides: { [id]: v } }));
    }
  });
});

it('A1: 値を動かしても面積は50のまま(R4.2)', () => {
  const a1 = problems.find((p) => p.id === 'a1')!;
  for (const s of [3, 5, 9]) for (const k of [0, 0.4, 1]) {
    expect(measureAt(a1, { area: 'tri' }, { s, k })).toBeCloseTo(50, 9);
  }
});

describe('図が、3.14の計算とは別の方法でも正しい', () => {
  const of = (id: string) => problems.find((p) => p.id === id)!;
  const shape = (id: string, step: number, el: string) => buildScene(of(id), step, 1).find((s) => s.id === el)!;
  const length = (s: Shape) => pointsOf(s).reduce((sum, p, i, a) => (i ? sum + distance(p, a[i - 1]!) : 0), 0);

  it('A3: 重なりの面積', () => {
    expect(polygonArea(pointsOf(shape('a3', THINKING, 'leaf')))).toBeCloseTo(50 * Math.PI - 100, 0);
  });
  it('C1: 面積が20になるのは2回だけ', () => {
    const hits = Array.from({ length: 1101 }, (_, i) => i / 100).filter(
      (t) => Math.abs(measureAt(of('c1'), { area: 'tri' }, { t }) - 20) < 1e-9,
    );
    expect(hits).toEqual([2, 9]);
  });
  it('C2: 中心の通ったあとの長さ。ひと回りして元の位置に戻る', () => {
    const path = shape('c2', 0, 'path');
    expect(length(path)).toBeCloseTo(28 + 2 * Math.PI, 2);
    expect(distance(pointsOf(path)[0]!, pointsOf(path).at(-1)!)).toBeLessThan(1e-5);
  });
  it('C3: 頂点Bの通ったあとの長さ', () => {
    expect(length(shape('c3', 1, 'path'))).toBeCloseTo(8 * Math.PI, 2);
  });
  it('A4: 円はおうぎ形からはみ出さず、3つの辺すべてにふれる', () => {
    const ball = pointsOf(shape('a4', THINKING, 'ball'));
    expect(Math.max(...ball.map((p) => Math.hypot(...p)))).toBeCloseTo(6, 2);
    expect(Math.min(...ball.map((p) => p[1]))).toBeCloseTo(0, 2);
    expect(Math.min(...ball.map(([x, y]) => (Math.sqrt(3) * x - y) / 2))).toBeCloseTo(0, 2);
  });
  it('C4: 2人が初めて同じ辺の上に来るのは7.5分後', () => {
    const at = (t: number) => buildScene(of('c4'), THINKING, 1, { overrides: { t } });
    const sees = (t: number) => {
      const [a, b] = ['a', 'b'].map((id) => pointsOf(at(t).find((s) => s.id === id)!)[0]!) as [Vec, Vec];
      return ([[0, 0], [0, 180], [1, 0], [1, 120]] as const).some(
        ([axis, v]) => Math.abs(a[axis] - v) < 1e-6 && Math.abs(b[axis] - v) < 1e-6,
      );
    };
    expect(Array.from({ length: 801 }, (_, i) => i / 100).find(sees)).toBe(7.5);
  });
  it('D3: 糸は3cmの所を通る時が最も短い', () => {
    const p = of('d3');
    const at = (q: number) => measureAt(p, p.explore!.readouts[0]!.value, { o: 1, q });
    for (let q = 0; q <= 9; q += 0.5) if (q !== 3) expect(at(q)).toBeGreaterThan(at(3));
  });
});

describe('不正なデータを理由つきで拒む(R7.2)', () => {
  const a1 = () => structuredClone(files[`${dir}/a1.json`]) as any;
  const reasons = (d: unknown) => {
    const r = parseProblem(d);
    return r.ok ? '' : r.errors.join('\n');
  };
  it.each<[string, (d: any) => void, string]>([
    ['未知の項目', (d) => (d.script = 'alert(1)'), 'script'],
    ['ない点の参照', (d) => (d.elements.tri.polygon[0] = 'Z'), '点「Z」'],
    ['点の定義の中の、ない点', (d) => (d.points.P.along[0] = 'Z'), '点「Z」'],
    ['ない部品の強調', (d) => d.steps[0].highlight.push('zz'), '部品「zz」'],
    ['文中の、ない部品', (d) => (d.steps[0].text = '[zz:これ]'), '部品「zz」'],
    ['ない値のアニメーション', (d) => (d.steps[0].animate = { q: 1 }), '値「q」'],
    ['文字列の式', (d) => (d.points.A.xy[0] = '1+1'), 'points.A'],
    ['立体の点に、見る向きがない', (d) => (d.space = { S: { xyz: [0, 0, 0] } }), 'camera'],
    ['範囲のないスライダー', (d) => delete d.params.s.max, 'params.s'],
  ])('%s', (_n, change, reason) => {
    const d = a1();
    change(d);
    expect(reasons(d)).toContain(reason);
  });
  it('不正な問題だけを除き、残りは使える', () => {
    const log: string[] = [];
    const out = loadProblems({ 'x/a1.json': a1(), 'x/bad.json': {}, 'x/other.json': a1() }, (m) => log.push(m));
    expect(out.map((p) => p.id)).toEqual(['a1']);
    expect(log).toHaveLength(2);
  });
});
