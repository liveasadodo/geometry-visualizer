/** 学習の印。seen: 最後まで見た、ok: わかった、again: もう一回 */
export type Mark = 'seen' | 'ok' | 'again';
export type Saved = { furigana: boolean; marks: Record<string, Mark> };

const KEY = 'geometry-visualizer';
const MARKS: unknown[] = ['seen', 'ok', 'again'];

/** 端末に保存した内容。保存できない環境や、こわれた内容のときは初期値を使う */
export function load(storage: () => Storage = () => localStorage): Saved {
  try {
    const data = JSON.parse(storage().getItem(KEY) ?? '{}') as { furigana?: unknown; marks?: unknown };
    const marks = typeof data?.marks === 'object' && data.marks !== null ? data.marks : {};
    return {
      furigana: data?.furigana !== false,
      marks: Object.fromEntries(Object.entries(marks).filter(([, m]) => MARKS.includes(m))) as Record<string, Mark>,
    };
  } catch {
    return { furigana: true, marks: {} };
  }
}

export function save(data: Saved, storage: () => Storage = () => localStorage): void {
  try {
    storage().setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できなくても、画面を閉じるまでは印と設定が残る
  }
}
