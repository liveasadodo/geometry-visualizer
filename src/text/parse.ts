export type Glossary = Record<string, string>;

export type Inline = { kind: 'text'; text: string } | { kind: 'ruby'; text: string; ruby: string };
export type Token = Inline | { kind: 'term'; ref: string; children: Inline[] };

const RUBY = /\{([^{}|]+)\|([^{}|]+)\}/g;
const TERM = /\[([A-Za-z]\w*):([^\[\]]+)\]/g;

/** 正規表現の一致部分と、その間の文字を順に取り出す */
function split<T>(s: string, re: RegExp, plain: (s: string) => T[], hit: (m: RegExpExecArray) => T): T[] {
  const out: T[] = [];
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push(...plain(s.slice(last, m.index)));
    out.push(hit(m));
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(...plain(s.slice(last)));
  return out;
}

function glossaryPattern(g: Glossary): RegExp | null {
  const words = Object.keys(g).sort((a, b) => b.length - a.length);
  if (words.length === 0) return null;
  return new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
}

/** 用語集の語に自動でふりがなを付け、[id:文] を色つき用語として取り出す */
export function parseText(s: string, glossary: Glossary): Token[] {
  const words = glossaryPattern(glossary);
  const text = (t: string): Inline[] => [{ kind: 'text', text: t }];
  const auto = (t: string): Inline[] =>
    words
      ? split<Inline>(t, words, text, (m) => ({ kind: 'ruby', text: m[0], ruby: glossary[m[0]]! }))
      : text(t);
  const inline = (t: string): Inline[] =>
    split<Inline>(t, RUBY, auto, (m) => ({ kind: 'ruby', text: m[1]!, ruby: m[2]! }));
  return split<Token>(s, TERM, inline, (m) => ({ kind: 'term', ref: m[1]!, children: inline(m[2]!) }));
}

export const termRefs = (s: string): string[] => [...s.matchAll(TERM)].map((m) => m[1]!);

/** 記法とふりがなを除いた本文 */
export const plainText = (s: string): string => s.replace(TERM, '$2').replace(RUBY, '$1');
