import { z } from 'zod';
import type { Measure, Num } from '../geometry/expr';
import type { PointDef } from '../geometry/points';
import type { SpaceDef } from '../geometry/space';

const id = z.string().regex(/^[A-Za-z]\w*$/);
const pair = z.tuple([id, id]);
const paramRef = z.strictObject({ param: id });

const arith = (self: z.ZodType, leaves: z.ZodType[]) =>
  z.union([
    z.number(),
    ...leaves,
    z.strictObject({ add: z.array(self).min(1) }),
    z.strictObject({ sub: z.tuple([self, self]) }),
    z.strictObject({ mul: z.array(self).min(1) }),
    z.strictObject({ div: z.tuple([self, self]) }),
    z.strictObject({ min: z.array(self).min(1) }),
    z.strictObject({ max: z.array(self).min(1) }),
  ]);

const num: z.ZodType<Num> = z.lazy(() => arith(num, [paramRef]) as z.ZodType<Num>);
const measure: z.ZodType<Measure> = z.lazy(
  () =>
    arith(measure, [
      paramRef,
      z.strictObject({ area: z.union([id, z.array(id).min(3)]) }),
      z.strictObject({ length: pair }),
      z.strictObject({ angle: z.tuple([id, id, id]) }),
      /** おうぎ形の弧の長さと面積(円周率3.14) */
      z.strictObject({ arc: id }),
      z.strictObject({ sectorArea: id }),
      z.strictObject({ volume: id }),
    ]) as z.ZodType<Measure>,
);

const point: z.ZodType<PointDef> = z.union([
  z.strictObject({ xy: z.tuple([num, num]) }),
  z.strictObject({ along: pair, ratio: num }),
  z.strictObject({ intersect: z.tuple([pair, pair]) }),
  z.strictObject({ rotate: id, center: id, deg: num }),
  z.strictObject({ reflect: id, line: pair }),
  z.strictObject({ translate: id, by: z.tuple([num, num]) }),
  z.strictObject({ onPath: z.array(id).min(2), distance: num }),
  /** 凸多角形の外側を転がる円の中心 */
  z.strictObject({ offsetPath: z.array(id).min(3), radius: num, distance: num }),
]);

const triple = z.tuple([num, num, num]);
const spacePoint: z.ZodType<SpaceDef> = z.union([
  z.strictObject({ xyz: triple }),
  z.strictObject({ along: pair, ratio: num }),
  z.strictObject({ translate: id, by: triple }),
  z.strictObject({ rotateZ: id, center: id, deg: num }),
]);

const color = z.enum(['base', 'main', 'sub', 'accent']);
export type Color = z.infer<typeof color>;

const element = z.union([
  z.strictObject({ polygon: z.array(id).min(3), color, dash: z.boolean().optional() }),
  z.strictObject({
    segment: pair,
    color,
    dash: z.boolean().optional(),
    /** 平行を表す矢印 */
    parallel: z.boolean().optional(),
    /** 等しい長さを表す印の本数 */
    ticks: z.number().int().min(1).max(3).optional(),
  }),
  z.strictObject({ dot: id, color }),
  /** 点の名前。dir は点から見た文字の方角。away は、その点から遠ざかる側に置く */
  z.strictObject({
    label: id,
    text: z.string().min(1),
    dir: z.enum(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']),
  }),
  z.strictObject({ label: id, text: z.string().min(1), away: id }),
  /** 長さや比の表示。始点から終点へ進む向きの右側に描く */
  z.strictObject({ dimension: pair, value: num, unit: z.string() }),
  z.strictObject({ dimension: pair, text: z.string().min(1) }),
  /** 角の印。text がなければ、図から測った大きさを表示する */
  z.strictObject({ angle: z.tuple([id, id, id]), color, text: z.string().optional(), size: z.number().positive().optional() }),
  /** おうぎ形。sweep は from から回す角度で、反時計回りが正 */
  z.strictObject({ sector: id, from: id, sweep: num, color }),
  /** 2つのおうぎ形の重なり */
  z.strictObject({ overlap: pair, color }),
  z.strictObject({ circle: id, radius: num, color }),
  /** 値が from から今の値まで変わる間に、点が通ったあと。every は計算する間隔 */
  z.strictObject({ trace: id, param: id, from: z.number(), every: z.number().positive(), color }),
  z.strictObject({
    graph: z.strictObject({
      param: id,
      value: measure,
      x: z.tuple([z.number(), z.number()]),
      y: z.tuple([z.number(), z.number()]),
      every: z.number().positive(),
      box: z.tuple([z.number(), z.number(), z.number(), z.number()]),
      xTicks: z.array(z.number()),
      yTicks: z.array(z.number()),
      xLabel: z.string(),
      yLabel: z.string(),
      guide: z.number().optional(),
    }),
    color,
  }),
  /** 凸多面体。面ごとに頂点を並べる */
  z.strictObject({ solid: z.array(z.array(id).min(3)).min(4), color }),
  /** 縦の軸のまわりの回転体。[軸からの長さ, 高さ] を下から並べる */
  z.strictObject({ revolve: z.array(z.tuple([num, num])).min(3), sweep: num, lift: num.optional(), color }),
]);
export type ElementDef = z.infer<typeof element>;

const param = z.strictObject({
  value: z.number(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  label: z.string().optional(),
  unit: z.string().optional(),
});

const step = z.strictObject({
  text: z.string().min(1),
  formula: z.string().optional(),
  show: z.array(id).default([]),
  hide: z.array(id).default([]),
  highlight: z.array(id).default([]),
  animate: z.record(id, z.number()).default({}),
  /** 動きの長さ(秒) */
  seconds: z.number().positive().max(10).optional(),
});

export const problemSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  field: z.enum(['area', 'angle', 'motion', 'solid']),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  title: z.string().min(1),
  statement: z.string().min(1),
  view: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  params: z.record(id, param).default({}),
  points: z.record(id, point).default({}),
  /** 立体の点。cameraから見た位置に投影され、平面の部品からも使える */
  space: z.record(id, spacePoint).default({}),
  camera: z.strictObject({ yaw: num, pitch: num, target: z.tuple([z.number(), z.number(), z.number()]) }).optional(),
  elements: z.record(id, element),
  initial: z.strictObject({ show: z.array(id).min(1) }),
  hints: z.array(z.strictObject({ text: z.string().min(1), highlight: z.array(id).default([]) })),
  steps: z.array(step).min(1),
  explore: z
    .strictObject({
      params: z.array(id).min(1),
      readouts: z.array(z.strictObject({ label: z.string(), value: measure, unit: z.string() })),
    })
    .optional(),
  answer: z.strictObject({
    text: z.string().min(1),
    checks: z
      .array(z.strictObject({ at: z.enum(['start', 'end']).default('start'), with: z.record(id, z.number()).default({}), value: measure, equals: z.number() }))
      .min(1),
  }),
  point: z.string().min(1),
});

export type Problem = z.infer<typeof problemSchema>;
export type Field = Problem['field'];
