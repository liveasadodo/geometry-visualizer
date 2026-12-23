import { expect, it } from 'vitest';
import { load, save } from '../src/progress/store';

const memory = (init?: string) => {
  let v = init ?? null;
  return () => ({ getItem: () => v, setItem: (_: string, x: string) => (v = x) }) as unknown as Storage;
};
const blocked = () => { throw new Error('SecurityError'); };

it('保存した内容を読み戻せる', () => {
  const s = memory();
  save({ furigana: false, marks: { a1: 'ok' } }, s);
  expect(load(s)).toEqual({ furigana: false, marks: { a1: 'ok' } });
});
it('保存できない環境と、こわれた内容では初期値になる(R6.3)', () => {
  const initial = { furigana: true, marks: {} };
  expect(load(blocked)).toEqual(initial);
  expect(() => save({ ...initial }, blocked)).not.toThrow();
  for (const bad of ['{', 'null', '{"marks":{"a1":"x"}}', '{"marks":3}']) expect(load(memory(bad))).toEqual(initial);
});
