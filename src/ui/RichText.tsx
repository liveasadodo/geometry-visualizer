import { createContext, useContext, useMemo } from 'react';
import { glossary } from '../content';
import type { Problem } from '../schema/problem';
import { parseText, type Inline } from '../text/parse';

export const Furigana = createContext(true);

/** ふりがなと、図と同じ色の用語を表示する */
export function RichText({ text, problem }: { text: string; problem?: Problem }) {
  const furigana = useContext(Furigana);
  const tokens = useMemo(() => parseText(text, glossary), [text]);
  const inline = (t: Inline, i: number) =>
    t.kind === 'ruby' && furigana ? (
      <ruby key={i}>{t.text}<rt>{t.ruby}</rt></ruby>
    ) : (
      <span key={i}>{t.text}</span>
    );
  return (
    <>
      {tokens.map((t, i) => {
        if (t.kind !== 'term') return inline(t, i);
        const el = problem?.elements[t.ref];
        const color = el && 'color' in el ? el.color : 'base';
        return <b key={i} className={`term c-${color}`}>{t.children.map(inline)}</b>;
      })}
    </>
  );
}
