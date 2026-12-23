import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ステップ内の進み具合(0〜1)。play で最初から再生し、finish で終わりへ飛ぶ */
export function useProgress() {
  const [t, setT] = useState(1);
  const frame = useRef(0);
  const finish = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setT(1);
  }, []);
  const play = useCallback((ms: number) => {
    cancelAnimationFrame(frame.current);
    if (reduced()) return setT(1);
    setT(0);
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const x = Math.min(1, (now - start) / ms);
      setT(ease(x));
      if (x < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { t, play, finish };
}
