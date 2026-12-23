import { describe, expect, it } from 'vitest';
import { parseText, plainText } from '../src/text/parse';

const g = { 平行: 'へいこう', 平行四辺形: 'へいこうしへんけい', 底辺: 'ていへん' };

describe('文の解析', () => {
  it('用語集の語にだけ、長い語を優先してふりがなを付ける', () => {
    expect(parseText('平行四辺形の面積', g)).toEqual([
      { kind: 'ruby', text: '平行四辺形', ruby: 'へいこうしへんけい' },
      { kind: 'text', text: 'の面積' },
    ]);
  });
  it('色つき用語の中にもふりがなが付く', () => {
    expect(parseText('[bd:底辺BD]と{弦|げん}', g)).toEqual([
      { kind: 'term', ref: 'bd', children: [{ kind: 'ruby', text: '底辺', ruby: 'ていへん' }, { kind: 'text', text: 'BD' }] },
      { kind: 'text', text: 'と' },
      { kind: 'ruby', text: '弦', ruby: 'げん' },
    ]);
  });
  it('本文だけを取り出す', () => {
    expect(plainText('[bd:{底辺|ていへん}BD]です')).toBe('底辺BDです');
  });
});
