import type { Arith, Params } from '../geometry/expr';
import { buildScene, measureAt, stateAt, THINKING } from '../scene/scene';
import { termRefs } from '../text/parse';
import { problemSchema, type ElementDef, type Problem } from './problem';

export type ParseResult = { ok: true; problem: Problem } | { ok: false; errors: string[] };

/** 形式、参照先、図が計算できることを検査する。理由はまとめて返す */
export function parseProblem(data: unknown): ParseResult {
  const parsed = problemSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || '全体'}: ${i.message}`) };
  }
  const problem = parsed.data;
  const errors = [...referenceErrors(problem)];
  if (errors.length === 0) errors.push(...calculationErrors(problem));
  return errors.length > 0 ? { ok: false, errors } : { ok: true, problem };
}

function referenceErrors(p: Problem): string[] {
  const errors: string[] = [];
  const element = (id: string, where: string) => {
    if (!Object.hasOwn(p.elements, id)) errors.push(`${where}: 部品「${id}」がありません`);
  };
  const point = (id: string, where: string) => {
    if (!Object.hasOwn(p.points, id) && !Object.hasOwn(p.space, id)) errors.push(`${where}: 点「${id}」がありません`);
  };
  const param = (id: string, where: string) => {
    if (!Object.hasOwn(p.params, id)) errors.push(`${where}: 値「${id}」がありません`);
  };

  for (const id of Object.keys(p.space)) {
    if (Object.hasOwn(p.points, id)) errors.push(`space.${id}: 平面の点と同じ名前です`);
  }
  if (Object.keys(p.space).length > 0 && !p.camera) errors.push('camera: 立体の点には camera が必要です');
  const measure = (e: Arith<object>, where: string): void => {
    if (typeof e === 'number') return;
    for (const [k, v] of Object.entries(e)) {
      if (k === 'param') param(v, where);
      else if (['arc', 'sectorArea', 'volume'].includes(k) || (k === 'area' && typeof v === 'string')) element(v, where);
      else if (k === 'area' || k === 'length' || k === 'angle') v.forEach((r: string) => point(r, where));
      else v.forEach((x: Arith<object>) => measure(x, where));
    }
  };

  for (const [id, el] of Object.entries(p.elements)) {
    const where = `elements.${id}`;
    pointRefs(el).forEach((r) => point(r, where));
    if ('overlap' in el) el.overlap.forEach((r) => element(r, where));
    if ('trace' in el) param(el.param, where);
    if ('solid' in el) {
      el.solid.flat().forEach((r) => Object.hasOwn(p.space, r) || errors.push(`${where}: 立体の点「${r}」がありません`));
    }
    if ('graph' in el) {
      param(el.graph.param, where);
      measure(el.graph.value, where);
    }
  }

  p.initial.show.forEach((id) => element(id, 'initial.show'));
  termRefs(p.statement).forEach((id) => element(id, 'statement'));
  termRefs(p.point).forEach((id) => element(id, 'point'));
  p.hints.forEach((h, i) => [...h.highlight, ...termRefs(h.text)].forEach((id) => element(id, `hints.${i}`)));
  p.steps.forEach((s, i) => {
    [...s.show, ...s.hide, ...s.highlight, ...termRefs(s.text)].forEach((id) => element(id, `steps.${i}`));
    Object.keys(s.animate).forEach((id) => param(id, `steps.${i}.animate`));
  });
  p.explore?.params.forEach((id) => {
    param(id, 'explore.params');
    const d = p.params[id];
    if (d && (d.min === undefined || d.max === undefined || !d.label)) {
      errors.push(`params.${id}: 動かせる値には min、max、label が必要です`);
    }
  });
  p.explore?.readouts.forEach((r, i) => measure(r.value, `explore.readouts.${i}`));
  p.answer.checks.forEach((c, i) => {
    measure(c.value, `answer.checks.${i}`);
    Object.keys(c.with).forEach((id) => param(id, `answer.checks.${i}.with`));
  });
  return errors;
}

function pointRefs(el: ElementDef): string[] {
  if ('polygon' in el) return el.polygon;
  if ('segment' in el) return el.segment;
  if ('dot' in el) return [el.dot];
  if ('label' in el) return 'away' in el ? [el.label, el.away] : [el.label];
  if ('dimension' in el) return el.dimension;
  if ('angle' in el) return el.angle;
  if ('sector' in el) return [el.sector, el.from];
  if ('circle' in el) return [el.circle];
  if ('trace' in el) return [el.trace];
  return [];
}

/** 全ステップの前後と、動かせる値の両端で図を計算してみる */
function calculationErrors(p: Problem): string[] {
  const attempt = (where: string, run: () => unknown): string[] => {
    try {
      run();
      return [];
    } catch (e) {
      return [`${where}: ${e instanceof Error ? e.message : String(e)}`];
    }
  };
  const last = p.steps.length - 1;
  const errors: string[] = [];
  for (let i = THINKING; i <= last; i++) errors.push(...attempt(`steps.${i}`, () => buildScene(p, i, 1)));

  const readouts = p.explore?.readouts ?? [];
  let corners: Params[] = [{}];
  for (const id of p.explore?.params ?? []) {
    const d = p.params[id]!;
    corners = corners.flatMap((c) => [{ ...c, [id]: d.min! }, { ...c, [id]: d.max! }]);
  }
  for (const c of corners) {
    errors.push(
      ...attempt(`explore ${JSON.stringify(c)}`, () => {
        buildScene(p, last, 1, { overrides: c });
        readouts.forEach((r) => measureAt(p, r.value, { ...stateAt(p, last).params, ...c }));
      }),
    );
  }
  p.answer.checks.forEach((c, i) =>
    errors.push(...attempt(`answer.checks.${i}`, () => measureAt(p, c.value, checkParams(p, c)))),
  );
  return errors;
}

type Check = Problem['answer']['checks'][number];
export const checkParams = (p: Problem, c: Check): Params => ({
  ...stateAt(p, c.at === 'start' ? THINKING : p.steps.length - 1).params,
  ...c.with,
});
