import { evalArith, evalNum, GeometryError, PI, type Measure, type Params } from '../geometry/expr';
import { resolvePoints, type Points } from '../geometry/points';
import {
  distance3, makeCamera, resolveSpace, revolveVolume, revolveWire, solidVolume, solidWire,
  type Camera, type Profile, type SpacePoints, type Wire,
} from '../geometry/space';
import { angle, arcPoints, distance, overlap, polygonArea, type Vec } from '../geometry/vec';
import type { Color, ElementDef, Problem } from '../schema/problem';

type Common = { id: string; opacity: number; emphasized: boolean };
type Body =
  | { kind: 'polygon'; points: Vec[]; color: Color; dash: boolean }
  | { kind: 'curve'; points: Vec[]; color: Color }
  | { kind: 'segment'; from: Vec; to: Vec; color: Color; dash: boolean; parallel: boolean; ticks: number }
  | { kind: 'dot'; at: Vec; color: Color }
  | { kind: 'label'; at: Vec; text: string; dir: string | Vec }
  | { kind: 'dimension'; from: Vec; to: Vec; text: string }
  | { kind: 'angle'; at: Vec; from: Vec; to: Vec; text: string; right: boolean; size: number; color: Color }
  | { kind: 'wire'; wire: Wire; depth: number; color: Color }
  | {
      kind: 'graph'; color: Color; origin: Vec; xEnd: Vec; yEnd: Vec; curve: Vec[]; guide: [Vec, Vec] | null;
      xTicks: { at: Vec; text: string }[]; yTicks: { at: Vec; text: string }[]; xLabel: string; yLabel: string;
    };
export type Shape = Common & Body;

/** 利用者が見る向きを変えた角度 */
export type Turn = { yaw: number; pitch: number };
export type SceneOptions = { overrides?: Params; hintHighlight?: string[]; turn?: Turn };

/** 問題を考える段階(まだ解説を見ていない)を表すステップ番号 */
export const THINKING = -1;
const DIM = 0.3;

type State = { params: Params; visible: Set<string>; highlight: string[] };

/** 最初の図に、指定のステップまでの変更を順に重ねた状態 */
export function stateAt(problem: Problem, step: number): State {
  const params: Params = {};
  for (const [k, p] of Object.entries(problem.params)) params[k] = p.value;
  const visible = new Set(problem.initial.show);
  let highlight: string[] = [];
  for (const s of problem.steps.slice(0, step + 1)) {
    Object.assign(params, s.animate);
    s.hide.forEach((id) => visible.delete(id));
    s.show.forEach((id) => visible.add(id));
    highlight = s.highlight;
  }
  return { params, visible, highlight };
}

function opacityOf(problem: Problem, id: string, s: State): number {
  if (!s.visible.has(id)) return 0;
  const el = problem.elements[id]!;
  // 文字のある部品は、注目の外でも読めるように薄くしない
  if ('label' in el || 'dimension' in el || 'angle' in el || 'graph' in el) return 1;
  return s.highlight.length > 0 && !s.highlight.includes(id) ? DIM : 1;
}

/** t=0 と t=1 で、a と b に誤差なく一致する */
const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;

type World = { flat: Points; space: SpacePoints; camera: Camera | null };

function resolveWorld(problem: Problem, params: Params, turn: Turn = { yaw: 0, pitch: 0 }): World {
  const space = resolveSpace(problem.space, params);
  const flat: Points = { ...resolvePoints(problem.points, params) };
  if (!problem.camera) return { flat, space, camera: null };
  const { yaw, pitch, target } = problem.camera;
  const camera = makeCamera(
    evalNum(yaw, params) + turn.yaw,
    Math.max(-85, Math.min(85, evalNum(pitch, params) + turn.pitch)),
    target,
  );
  for (const [id, p] of Object.entries(space)) flat[id] = camera.project(p);
  return { flat, space, camera };
}

/** 図は、ここに渡した値だけで決まる。t はステップ内の進み具合(0〜1) */
export function buildScene(problem: Problem, step: number, t: number, options: SceneOptions = {}): Shape[] {
  const { overrides = {}, hintHighlight = [], turn } = options;
  const prev = stateAt(problem, step - 1);
  const next = stateAt(problem, step);
  if (step === THINKING) next.highlight = prev.highlight = hintHighlight;

  const params: Params = {};
  for (const k of Object.keys(next.params)) {
    params[k] = overrides[k] ?? mix(prev.params[k]!, next.params[k]!, t);
  }
  const world = resolveWorld(problem, params, turn);

  const shapes: Shape[] = [];
  for (const [id, el] of Object.entries(problem.elements)) {
    const opacity = mix(opacityOf(problem, id, prev), opacityOf(problem, id, next), t);
    if (opacity <= 0) continue;
    shapes.push({ id, opacity, emphasized: next.highlight.includes(id), ...buildElement(problem, el, params, world) });
  }
  return backToFront(shapes);
}

/** 立体どうしだけを、奥から順に並べかえる */
function backToFront(shapes: Shape[]): Shape[] {
  const depth = (s: Shape) => (s.kind === 'wire' ? s.depth : 0);
  const wires = shapes.filter((s) => s.kind === 'wire').sort((a, b) => depth(b) - depth(a));
  return shapes.map((s) => (s.kind === 'wire' ? wires.shift()! : s));
}

function buildElement(problem: Problem, el: ElementDef, params: Params, world: World): Body {
  const at = (id: string) => world.flat[id]!;
  const num = (e: Parameters<typeof evalNum>[0]) => evalNum(e, params);

  if ('polygon' in el) return { kind: 'polygon', points: el.polygon.map(at), color: el.color, dash: el.dash ?? false };
  if ('segment' in el) {
    const [a, b] = el.segment;
    return {
      kind: 'segment', from: at(a), to: at(b), color: el.color,
      dash: el.dash ?? false, parallel: el.parallel ?? false, ticks: el.ticks ?? 0,
    };
  }
  if ('dot' in el) return { kind: 'dot', at: at(el.dot), color: el.color };
  if ('label' in el) {
    const p = at(el.label);
    if ('dir' in el) return { kind: 'label', at: p, text: el.text, dir: el.dir };
    const c = at(el.away);
    const d = distance(p, c) || 1;
    return { kind: 'label', at: p, text: el.text, dir: [(p[0] - c[0]) / d, (p[1] - c[1]) / d] };
  }
  if ('dimension' in el) {
    const [a, b] = el.dimension;
    const text = 'text' in el ? el.text : `${formatNumber(num(el.value))}${el.unit}`;
    return { kind: 'dimension', from: at(a), to: at(b), text };
  }
  if ('angle' in el) {
    const [a, o, b] = el.angle.map(at) as [Vec, Vec, Vec];
    const deg = angle(a, o, b);
    return {
      kind: 'angle', at: o, from: a, to: b, color: el.color, size: el.size ?? 1,
      text: el.text ?? `${formatNumber(deg)}°`, right: Math.abs(deg - 90) < 1e-6,
    };
  }
  if ('sector' in el) {
    const points = [at(el.sector), ...arcPoints(at(el.sector), at(el.from), num(el.sweep))];
    return { kind: 'polygon', points, color: el.color, dash: false };
  }
  if ('overlap' in el) {
    const [a, b] = el.overlap.map((id) => {
      const s = buildElement(problem, problem.elements[id]!, params, world);
      if (s.kind !== 'polygon') throw new GeometryError(`「${id}」との重なりは求められません`);
      return s.points;
    });
    return { kind: 'polygon', points: overlap(a!, b!), color: el.color, dash: false };
  }
  if ('circle' in el) {
    const o = at(el.circle);
    return { kind: 'polygon', points: arcPoints(o, [o[0] + num(el.radius), o[1]], 360, 4), color: el.color, dash: false };
  }
  if ('trace' in el) {
    const points = sweepParam(el.from, params[el.param]!, el.every).map(
      (v) => resolveWorld(problem, { ...params, [el.param]: v }).flat[el.trace]!,
    );
    return { kind: 'curve', points, color: el.color };
  }
  if ('graph' in el) return buildGraph(problem, el, params);

  const camera = world.camera;
  if (!camera) throw new GeometryError('立体を描くには camera が必要です');
  if ('solid' in el) {
    const ids = [...new Set(el.solid.flat())];
    const depth = ids.reduce((s, id) => s + camera.depth(world.space[id]!), 0) / ids.length;
    return { kind: 'wire', wire: solidWire(el.solid, world.space, camera), depth, color: el.color };
  }
  const profile = profileOf(el, params);
  const middle = (profile[0]![1] + profile.at(-1)![1]) / 2;
  return {
    kind: 'wire', wire: revolveWire(profile, num(el.sweep), camera), depth: camera.depth([0, 0, middle]), color: el.color,
  };
}

function profileOf(el: Extract<ElementDef, { revolve: unknown }>, params: Params): Profile {
  const lift = el.lift === undefined ? 0 : evalNum(el.lift, params);
  return el.revolve.map(([r, z]) => [evalNum(r, params), evalNum(z, params) + lift]);
}

/** from から to まで。折れ曲がる点を飛ばさないよう、every の倍数で刻む */
function sweepParam(from: number, to: number, every: number): number[] {
  const n = Math.floor(Math.abs(to - from) / every + 1e-9);
  const s = Math.sign(to - from);
  return [...Array.from({ length: n + 1 }, (_, i) => from + s * i * every), to];
}

function buildGraph(problem: Problem, el: Extract<ElementDef, { graph: unknown }>, params: Params): Body {
  const g = el.graph;
  const [x0, y0, x1, y1] = g.box;
  const put = (x: number, y: number): Vec => [
    x0 + ((x - g.x[0]) / (g.x[1] - g.x[0])) * (x1 - x0),
    y0 + ((y - g.y[0]) / (g.y[1] - g.y[0])) * (y1 - y0),
  ];
  return {
    kind: 'graph', color: el.color,
    origin: [x0, y0], xEnd: [x1, y0], yEnd: [x0, y1],
    curve: sweepParam(g.x[0], params[g.param]!, g.every).map((v) =>
      put(v, measureAt(problem, g.value, { ...params, [g.param]: v })),
    ),
    guide: g.guide === undefined ? null : [put(g.x[0], g.guide), put(g.x[1], g.guide)],
    xTicks: g.xTicks.map((v) => ({ at: put(v, g.y[0]), text: String(v) })),
    yTicks: g.yTicks.map((v) => ({ at: put(g.x[0], v), text: String(v) })),
    xLabel: g.xLabel, yLabel: g.yLabel,
  };
}

/** 図の座標から、面積・長さ・角度・体積を計算する */
export function measureAt(problem: Problem, value: Measure, params: Params): number {
  const { flat, space } = resolveWorld(problem, params);
  // 立体の点は、投影すると面積や角度が変わるため、平面の計算には使わせない
  const at = (id: string): Vec => {
    if (space[id]) throw new GeometryError(`立体の点「${id}」では、長さと体積だけを計算できます`);
    return flat[id]!;
  };
  const sector = (id: string) => {
    const el = problem.elements[id]!;
    if (!('sector' in el)) throw new GeometryError(`「${id}」はおうぎ形ではありません`);
    return { r: distance(at(el.sector), at(el.from)), part: Math.abs(evalNum(el.sweep, params)) / 360 };
  };
  return evalArith(value, (l) => {
    if ('param' in l) return evalNum(l, params);
    if ('length' in l) {
      const [a, b] = l.length;
      return space[a] && space[b] ? distance3(space[a], space[b]) : distance(at(a), at(b));
    }
    if ('angle' in l) return angle(at(l.angle[0]), at(l.angle[1]), at(l.angle[2]));
    if ('arc' in l) {
      const { r, part } = sector(l.arc);
      return 2 * PI * r * part;
    }
    if ('sectorArea' in l) {
      const { r, part } = sector(l.sectorArea);
      return PI * r * r * part;
    }
    if ('volume' in l) {
      const el = problem.elements[l.volume]!;
      if ('solid' in el) return solidVolume(el.solid, space);
      if ('revolve' in el) return revolveVolume(profileOf(el, params));
      throw new GeometryError(`「${l.volume}」は立体ではありません`);
    }
    if (Array.isArray(l.area)) return polygonArea(l.area.map(at));
    const el = problem.elements[l.area]!;
    if (!('polygon' in el)) throw new GeometryError(`「${l.area}」は多角形ではありません`);
    return polygonArea(el.polygon.map(at));
  });
}

/** 計算誤差を見せないよう、小数第2位までに丸める */
export const formatNumber = (n: number): string => String(Math.round(n * 100) / 100);
