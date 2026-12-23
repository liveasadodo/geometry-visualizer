/** 数値の式。文字列の式は受け付けず、四則演算だけを木構造で表す。L は葉の種類。 */
export type Arith<L> =
  | number
  | L
  | { add: Arith<L>[] }
  | { sub: [Arith<L>, Arith<L>] }
  | { mul: Arith<L>[] }
  | { div: [Arith<L>, Arith<L>] }
  | { min: Arith<L>[] }
  | { max: Arith<L>[] };

export type ParamRef = { param: string };
export type Num = Arith<ParamRef>;
export type Measure = Arith<
  | ParamRef
  | { area: string | string[] }
  | { length: [string, string] }
  | { angle: [string, string, string] }
  | { arc: string }
  | { sectorArea: string }
  | { volume: string }
>;

export class GeometryError extends Error {}

export function evalArith<L extends object>(e: Arith<L>, leaf: (l: L) => number): number {
  if (typeof e === 'number') return e;
  const go = (x: Arith<L>) => evalArith(x, leaf);
  if ('add' in e) return e.add.reduce<number>((s, x) => s + go(x), 0);
  if ('mul' in e) return e.mul.reduce<number>((s, x) => s * go(x), 1);
  if ('min' in e) return Math.min(...e.min.map(go));
  if ('max' in e) return Math.max(...e.max.map(go));
  if ('sub' in e) return go(e.sub[0]) - go(e.sub[1]);
  if ('div' in e) {
    const d = go(e.div[1]);
    if (Math.abs(d) < 1e-12) throw new GeometryError('0で割っています');
    return go(e.div[0]) / d;
  }
  return leaf(e as L);
}

/** 問題で使う円周率。検算もこの値で行う */
export const PI = 3.14;

export type Params = Record<string, number>;

export function evalNum(e: Num, params: Params): number {
  return evalArith<ParamRef>(e, ({ param }) => {
    const v = params[param];
    if (v === undefined) throw new GeometryError(`値「${param}」がありません`);
    return v;
  });
}
