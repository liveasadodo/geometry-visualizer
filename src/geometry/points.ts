import { evalNum, GeometryError, type Num, type Params } from './expr';
import { intersect, lerp, offsetPath, onPath, reflect, rotate, type Vec } from './vec';

export type PointDef =
  | { xy: [Num, Num] }
  | { along: [string, string]; ratio: Num }
  | { intersect: [[string, string], [string, string]] }
  | { rotate: string; center: string; deg: Num }
  | { reflect: string; line: [string, string] }
  | { translate: string; by: [Num, Num] }
  | { onPath: string[]; distance: Num }
  | { offsetPath: string[]; radius: Num; distance: Num };

export type Points = Record<string, Vec>;

/** 点の定義どうしの参照をたどり、すべての座標を求める。書く順番は問わない */
export function resolvePoints(defs: Record<string, PointDef>, params: Params): Points {
  const done: Points = {};
  const visiting = new Set<string>();
  const n = (e: Num) => evalNum(e, params);

  const get = (id: string): Vec => {
    const cached = done[id];
    if (cached) return cached;
    const def = defs[id];
    if (!def) throw new GeometryError(`点「${id}」がありません`);
    if (visiting.has(id)) throw new GeometryError(`点「${id}」の定義が循環しています`);
    visiting.add(id);
    const v = compute(def);
    visiting.delete(id);
    if (!v.every(Number.isFinite)) throw new GeometryError(`点「${id}」の座標が計算できません`);
    return (done[id] = v);
  };

  const compute = (d: PointDef): Vec => {
    if ('xy' in d) return [n(d.xy[0]), n(d.xy[1])];
    if ('along' in d) return lerp(get(d.along[0]), get(d.along[1]), n(d.ratio));
    if ('intersect' in d) {
      const [[a, b], [c, e]] = d.intersect;
      return intersect(get(a), get(b), get(c), get(e));
    }
    if ('rotate' in d) return rotate(get(d.rotate), get(d.center), n(d.deg));
    if ('reflect' in d) return reflect(get(d.reflect), get(d.line[0]), get(d.line[1]));
    if ('translate' in d) {
      const p = get(d.translate);
      return [p[0] + n(d.by[0]), p[1] + n(d.by[1])];
    }
    if ('offsetPath' in d) return offsetPath(d.offsetPath.map(get), n(d.radius), n(d.distance));
    return onPath(d.onPath.map(get), n(d.distance));
  };

  for (const id of Object.keys(defs)) get(id);
  return done;
}
