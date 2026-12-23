import { evalNum, GeometryError, PI, type Num, type Params } from './expr';
import { convexHull, rotate, type Vec } from './vec';

export type Vec3 = readonly [number, number, number];

export type SpaceDef =
  | { xyz: [Num, Num, Num] }
  | { along: [string, string]; ratio: Num }
  | { translate: string; by: [Num, Num, Num] }
  /** centerを通る縦の軸のまわりの回転 */
  | { rotateZ: string; center: string; deg: Num };

export type SpacePoints = Record<string, Vec3>;

const EPS = 1e-9;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const distance3 = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));

export function resolveSpace(defs: Record<string, SpaceDef>, params: Params): SpacePoints {
  const done: SpacePoints = {};
  const visiting = new Set<string>();
  const n = (e: Num) => evalNum(e, params);
  const get = (id: string): Vec3 => {
    const cached = done[id];
    if (cached) return cached;
    const d = defs[id];
    if (!d) throw new GeometryError(`点「${id}」がありません`);
    if (visiting.has(id)) throw new GeometryError(`点「${id}」の定義が循環しています`);
    visiting.add(id);
    const v = compute(d);
    visiting.delete(id);
    if (!v.every(Number.isFinite)) throw new GeometryError(`点「${id}」の座標が計算できません`);
    return (done[id] = v);
  };
  const compute = (d: SpaceDef): Vec3 => {
    if ('xyz' in d) return [n(d.xyz[0]), n(d.xyz[1]), n(d.xyz[2])];
    if ('along' in d) {
      const [a, b, t] = [get(d.along[0]), get(d.along[1]), n(d.ratio)];
      const v = sub(b, a);
      return [a[0] + v[0] * t, a[1] + v[1] * t, a[2] + v[2] * t];
    }
    if ('translate' in d) {
      const p = get(d.translate);
      return [p[0] + n(d.by[0]), p[1] + n(d.by[1]), p[2] + n(d.by[2])];
    }
    const [p, c] = [get(d.rotateZ), get(d.center)];
    const [x, y] = rotate([p[0], p[1]], [c[0], c[1]], n(d.deg));
    return [x, y, p[2]];
  };
  for (const id of Object.keys(defs)) get(id);
  return done;
}

/** 平行投影の向き。yawは左右、pitchは見下ろす角度(度) */
export type Camera = { project: (p: Vec3) => Vec; depth: (p: Vec3) => number; forward: Vec3 };

export function makeCamera(yaw: number, pitch: number, target: Vec3): Camera {
  const [a, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  const right: Vec3 = [Math.cos(a), Math.sin(a), 0];
  const [fx, fy] = [-Math.sin(a), Math.cos(a)];
  const up: Vec3 = [fx * Math.sin(p), fy * Math.sin(p), Math.cos(p)];
  const forward: Vec3 = [fx * Math.cos(p), fy * Math.cos(p), -Math.sin(p)];
  return {
    project: (q) => [dot(sub(q, target), right), dot(sub(q, target), up)],
    depth: (q) => dot(sub(q, target), forward),
    forward,
  };
}

/** 見取図。fillは手前の面、visibleは実線、hiddenは破線 */
export type Wire = { fill: Vec[][]; visible: Vec[][]; hidden: Vec[][] };

type Face = { ids: string[]; points: Vec3[]; normal: Vec3 };

/** 面の向きを外向きにそろえる。閉じた凸多面体でなければ拒む */
function outwardFaces(faces: string[][], at: SpacePoints): Face[] {
  const ids = [...new Set(faces.flat())];
  const all = ids.map((id) => at[id]!);
  const center = [0, 1, 2].map((i) => all.reduce((s, p) => s + p[i]!, 0) / all.length) as unknown as Vec3;
  const edges = new Map<string, number>();
  const result = faces.map((f) => {
    const points = f.map((id) => at[id]!);
    let normal: Vec3 = [0, 0, 0];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!;
      const c = cross(sub(p, points[0]!), sub(q, points[0]!));
      normal = [normal[0] + c[0], normal[1] + c[1], normal[2] + c[2]];
      const key = edgeKey(f[i]!, f[(i + 1) % f.length]!);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    });
    const len = Math.hypot(...normal);
    if (len < EPS) throw new GeometryError(`面 ${f.join('')} がつぶれています`);
    const s = (dot(normal, sub(points[0]!, center)) < 0 ? -1 : 1) / len;
    normal = [normal[0] * s, normal[1] * s, normal[2] * s];
    for (const p of points) {
      if (Math.abs(dot(normal, sub(p, points[0]!))) > 1e-6) throw new GeometryError(`面 ${f.join('')} が平らではありません`);
    }
    if (all.some((p) => dot(normal, sub(p, points[0]!)) > 1e-6)) throw new GeometryError('へこんだ立体は使えません');
    return { ids: f, points, normal };
  });
  if ([...edges.values()].some((n) => n !== 2)) throw new GeometryError('立体の面が閉じていません');
  return result;
}

const edgeKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

export function solidWire(faces: string[][], at: SpacePoints, cam: Camera): Wire {
  const wire: Wire = { fill: [], visible: [], hidden: [] };
  const edges = new Map<string, boolean>();
  for (const f of outwardFaces(faces, at)) {
    const front = dot(f.normal, cam.forward) < -EPS;
    if (front) wire.fill.push(f.points.map(cam.project));
    f.ids.forEach((id, i) => {
      const key = edgeKey(id, f.ids[(i + 1) % f.ids.length]!);
      edges.set(key, (edges.get(key) ?? false) || front);
    });
  }
  for (const [key, visible] of edges) {
    const [a, b] = key.split(' ');
    (visible ? wire.visible : wire.hidden).push([cam.project(at[a!]!), cam.project(at[b!]!)]);
  }
  return wire;
}

export function solidVolume(faces: string[][], at: SpacePoints): number {
  return outwardFaces(faces, at).reduce((sum, { points, normal }) => {
    let area: Vec3 = [0, 0, 0];
    points.forEach((p, i) => {
      const c = cross(p, points[(i + 1) % points.length]!);
      area = [area[0] + c[0], area[1] + c[1], area[2] + c[2]];
    });
    return sum + (Math.abs(dot(area, normal)) / 2) * (dot(points[0]!, normal) / 3);
  }, 0);
}

/** 断面の片側の輪郭。[軸からの長さ, 高さ] を下から並べ、両端は軸の上に置く */
export type Profile = Vec[];

/** z軸のまわりの回転体。sweepは回した角度(度) */
export function revolveWire(profile: Profile, sweep: number, cam: Camera): Wire {
  const wire: Wire = { fill: [], visible: [], hidden: [] };
  if (sweep <= 0) return wire;
  const at = (r: number, z: number, deg: number): Vec3 => {
    const t = (deg * Math.PI) / 180;
    return [r * Math.cos(t), r * Math.sin(t), z];
  };
  // 輪郭の各部分が回ってできる面の、外向きの法線
  const sides = profile.slice(1).map((b, i) => {
    const a = profile[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, nr: (b[1] - a[1]) / len, nz: -(b[0] - a[0]) / len };
  });
  const facing = (s: { nr: number; nz: number }, deg: number) => dot(at(s.nr, s.nz, deg), cam.forward) < -EPS;

  const outline: Vec[] = profile.map(([r, z]) => cam.project(at(r, z, 0)));
  const n = Math.max(1, Math.ceil(sweep / 3));
  profile.forEach(([r, z], i) => {
    if (r < EPS) return;
    const near = sides.slice(Math.max(0, i - 1), i + 1);
    let run: Vec[] = [];
    let state: boolean | undefined;
    for (let k = 0; k < n; k++) {
      const [d0, d1] = [(sweep * k) / n, (sweep * (k + 1)) / n];
      const visible = near.some((s) => facing(s, (d0 + d1) / 2));
      const from = cam.project(at(r, z, d0));
      if (visible !== state) {
        run = [from];
        (visible ? wire.visible : wire.hidden).push(run);
        state = visible;
      }
      run.push(cam.project(at(r, z, d1)));
      outline.push(from, run.at(-1)!);
    }
  });

  // 側面が見える・見えないの境目が、輪郭線になる
  const [vx, vy, vz] = cam.forward;
  const flat = Math.hypot(vx, vy);
  for (const s of sides) {
    if (s.nr < EPS || flat < EPS) continue;
    const c = (-s.nz * vz) / (s.nr * flat);
    if (Math.abs(c) > 1) continue;
    const mid = (Math.atan2(vy, vx) * 180) / Math.PI;
    const half = (Math.acos(c) * 180) / Math.PI;
    for (const deg of [mid - half, mid + half]) {
      if ((((deg % 360) + 360) % 360) > sweep) continue;
      wire.visible.push([cam.project(at(...s.a, deg)), cam.project(at(...s.b, deg))]);
    }
  }
  wire.fill.push(convexHull(outline));
  return wire;
}

/** 円すい台の体積の和。円周率は3.14 */
export const revolveVolume = (profile: Profile): number =>
  profile.slice(1).reduce((sum, [r2, z2], i) => {
    const [r1, z1] = profile[i]!;
    return sum + (PI * (z2 - z1) * (r1 * r1 + r1 * r2 + r2 * r2)) / 3;
  }, 0);
