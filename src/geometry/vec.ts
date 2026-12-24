import { GeometryError } from './expr';

export type Vec = readonly [number, number];

const EPS = 1e-9;
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];

export const distance = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** 直線abと直線cdの交点 */
export function intersect(a: Vec, b: Vec, c: Vec, d: Vec): Vec {
  const r = sub(b, a);
  const s = sub(d, c);
  const k = cross(r, s);
  if (Math.abs(k) <= EPS * Math.hypot(...r) * Math.hypot(...s)) {
    throw new GeometryError('平行な直線、または長さ0の線分の交点は求められません');
  }
  return lerp(a, b, cross(sub(c, a), s) / k);
}

/** 反時計回りを正とする回転 */
export function rotate(p: Vec, center: Vec, deg: number): Vec {
  const t = (deg * Math.PI) / 180;
  const [x, y] = sub(p, center);
  return [
    center[0] + x * Math.cos(t) - y * Math.sin(t),
    center[1] + x * Math.sin(t) + y * Math.cos(t),
  ];
}

/** 直線abを折り目とする折り返し */
export function reflect(p: Vec, a: Vec, b: Vec): Vec {
  const d = sub(b, a);
  const n = dot(d, d);
  if (n < EPS) throw new GeometryError('折り目の2点が同じ位置にあります');
  const foot = lerp(a, b, dot(sub(p, a), d) / n);
  return [2 * foot[0] - p[0], 2 * foot[1] - p[1]];
}

/** 折れ線の上を、はじめから指定の長さだけ進んだ位置。両端をこえた分は端に止める */
export function onPath(path: Vec[], length: number): Vec {
  let rest = Math.max(0, length);
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const d = distance(a, b);
    if (d > EPS && rest <= d) return lerp(a, b, rest / d);
    rest -= d;
  }
  return path[path.length - 1]!;
}

export function polygonArea(pts: Vec[]): number {
  return Math.abs(pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % pts.length]!), 0)) / 2;
}

/** 角aob(0〜180度) */
export function angle(a: Vec, o: Vec, b: Vec): number {
  const [u, v] = [sub(a, o), sub(b, o)];
  if (Math.hypot(...u) < EPS || Math.hypot(...v) < EPS) {
    throw new GeometryError('角の頂点と辺の点が同じ位置にあります');
  }
  return Math.abs((Math.atan2(cross(u, v), dot(u, v)) * 180) / Math.PI);
}

/**
 * 凸多角形の外側を半径rの円が転がるときの、中心の位置。
 * 最初の辺の始点の外側から、点の並び順に進む
 */
export function offsetPath(poly: Vec[], r: number, length: number): Vec {
  const signed = poly.reduce((s, p, i) => s + cross(p, poly[(i + 1) % poly.length]!), 0);
  const side = signed > 0 ? 1 : -1; // 反時計回りなら、外側は進む向きの右
  let rest = Math.max(0, length);
  let last: Vec = poly[0]!;
  for (let i = 0; i < poly.length; i++) {
    const [a, b, c] = [poly[i]!, poly[(i + 1) % poly.length]!, poly[(i + 2) % poly.length]!];
    const d = distance(a, b);
    const n: Vec = [(side * r * (b[1] - a[1])) / d, (-side * r * (b[0] - a[0])) / d];
    if (rest <= d) return lerp([a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], rest / d);
    rest -= d;
    const turn = 180 - angle(a, b, c);
    const arc = (turn * Math.PI * r) / 180;
    const from: Vec = [b[0] + n[0], b[1] + n[1]];
    if (rest <= arc) return rotate(from, b, (side * turn * rest) / arc);
    rest -= arc;
    last = rotate(from, b, side * turn);
  }
  return last;
}

/** fromからおうぎ形の弧にそってとった点。sweepは反時計回りを正とする */
export function arcPoints(center: Vec, from: Vec, sweep: number, every = 2): Vec[] {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / every));
  return Array.from({ length: n + 1 }, (_, i) => rotate(from, center, (sweep * i) / n));
}

/** 2つの凸多角形の重なり */
export function overlap(subject: Vec[], clip: Vec[]): Vec[] {
  const ccw = clip.reduce((s, p, i) => s + cross(p, clip[(i + 1) % clip.length]!), 0) > 0 ? 1 : -1;
  let out = subject;
  clip.forEach((a, i) => {
    const b = clip[(i + 1) % clip.length]!;
    const inside = (p: Vec) => ccw * cross(sub(b, a), sub(p, a));
    const input = out;
    out = [];
    input.forEach((p, j) => {
      const q = input[(j + 1) % input.length]!;
      const [dp, dq] = [inside(p), inside(q)];
      if (dp >= -EPS) out.push(p); // 境界の上の点を、計算誤差で落とさない
      if ((dp > EPS && dq < -EPS) || (dp < -EPS && dq > EPS)) out.push(lerp(p, q, dp / (dp - dq)));
    });
  });
  return out;
}

/** すべての点を囲む凸多角形 */
export function convexHull(pts: Vec[]): Vec[] {
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Vec[]) => {
    const h: Vec[] = [];
    for (const p of list) {
      while (h.length > 1 && cross(sub(h.at(-1)!, h.at(-2)!), sub(p, h.at(-2)!)) <= EPS) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
