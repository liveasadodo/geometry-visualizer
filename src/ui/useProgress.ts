import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * ステップ内の再生。position は再生時間の中の位置(0〜1)、t はそれを図の動きの進み具合に直した値。
 * start は最初から自動で再生し、resume は今の位置から(終わりなら最初から)再生する
 */
export function useProgress() {
  const [position, setPosition] = useState(1);
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);

  const pause = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
  }, []);
  const seek = useCallback((x: number) => {
    pause();
    setPosition(x);
  }, []);
  const run = (ms: number, from: number) => {
    seek(from);
    setPlaying(true);
    let begin: number | undefined;
    const tick = (now: number) => {
      begin ??= now - from * ms;
      const x = Math.min(1, (now - begin) / ms);
      setPosition(x);
      if (x < 1) frame.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame.current = requestAnimationFrame(tick);
  };
  const start = (ms: number) => (reduced() ? seek(1) : run(ms, 0));
  // 利用者が自分で再生を押した時は、動きを減らす設定でも動かす
  const resume = (ms: number) => run(ms, position < 1 ? position : 0);

  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { t: ease(position), position, playing, start, resume, pause, seek };
}
