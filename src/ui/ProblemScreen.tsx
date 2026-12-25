import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import nyantako from '../../assets/mascot/nyantako.svg?raw';
import type { Params } from '../geometry/expr';
import type { Mark } from '../progress/store';
import { Figure } from '../render/Figure';
import { buildScene, formatNumber, measureAt, stateAt, THINKING, type Turn } from '../scene/scene';
import type { Problem } from '../schema/problem';
import { RichText } from './RichText';
import { useProgress } from './useProgress';

const MOVE_MS = 1800;
const FADE_MS = 500;
/** 問題文を開いたままでも、解説がスクロールせずに見える画面 */
const ROOMY = '(min-width: 900px) and (min-height: 501px)';
const FRONT: Turn = { yaw: 0, pitch: 0 };

type Props = { problem: Problem; mark: Mark | undefined; onMark: (mark: Mark) => void };

export function ProblemScreen({ problem, mark, onMark }: Props) {
  const [step, setStep] = useState(THINKING);
  // 再描画を待たずに続けて操作されても、最新のステップから動けるようにする
  const latest = useRef(THINKING);
  const [hints, setHints] = useState(0);
  const [overrides, setOverrides] = useState<Params>({});
  const [turn, setTurn] = useState(FRONT);
  const { t, position, playing, start, resume, pause, seek } = useProgress();
  const screen = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);

  const last = problem.steps.length - 1;
  const thinking = step === THINKING;
  const current = problem.steps[step];

  const duration = (i: number) => {
    const s = problem.steps[i]!;
    return s.seconds ? s.seconds * 1000 : Object.keys(s.animate).length > 0 ? MOVE_MS : FADE_MS;
  };
  /** 図を、問題データどおりの値と向きに戻す */
  const reset = () => {
    setOverrides({});
    setTurn(FRONT);
  };
  useEffect(() => {
    if (step === last) onMark('seen');
    // 長い解説を読んだ後も、次のステップは先頭から見せる。どこがスクロールするかは、画面の形で変わる
    screen.current?.scrollTo(0, 0);
    panel.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [step]);
  const next = () => {
    if (latest.current >= last) return;
    reset();
    setStep(++latest.current);
    start(duration(latest.current));
  };
  const back = () => {
    if (latest.current === THINKING) return;
    reset();
    setStep(--latest.current);
    seek(1);
  };

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // スライダーの上では、矢印キーを値の変更に使う
      if (e.target instanceof HTMLInputElement || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hint = hints > 0 ? problem.hints[hints - 1]!.highlight : [];
  const shapes = buildScene(problem, step, t, { overrides, hintHighlight: hint, turn });

  return (
    <main className="problem" ref={screen}>
      <section className="stage">
        <Figure shapes={shapes} view={problem.view} title={problem.title}
          onTurn={problem.camera && ((d) => setTurn((v) => ({ yaw: v.yaw + d.yaw, pitch: v.pitch + d.pitch })))} />
        {problem.camera && (turn === FRONT
          ? <p className="turn-note">図をなぞると、向きが変わります</p>
          : <button className="turn-note" onClick={() => setTurn(FRONT)}>向きをもどす</button>)}
        {!thinking && (
          // 動かした値は戻すが、見る向きは保つ。好きな向きから動きを見られるようにするため
          <Player position={position} playing={playing} onPause={pause}
            onPlay={() => { setOverrides({}); resume(duration(step)); }}
            onSeek={(x) => { setOverrides({}); seek(x); }} />
        )}
      </section>

      <section className="panel" ref={panel}>
        {/* 狭い画面では解説中に問題文をたたみ、図と解説を同時に見せる */}
        <details className="statement" open={thinking || matchMedia(ROOMY).matches} key={String(thinking)}>
          <summary>問題</summary>
          <p><RichText text={problem.statement} problem={problem} /></p>
        </details>

        <div className="talk" aria-live="polite">
          {thinking ? (
            problem.hints.slice(0, hints).map((h, i) => (
              <Speech className="hint" title={`ヒント${i + 1}`} key={i}>
                <p><RichText text={h.text} problem={problem} /></p>
              </Speech>
            ))
          ) : (
            <Speech className="step" title={`解き方 ${step + 1}/${problem.steps.length}`}>
              <p><RichText text={current!.text} problem={problem} /></p>
              {current!.formula && <p className="formula">{current!.formula.split('=').map((f, i) => <Fragment key={i}>{i > 0 && <><wbr />=</>}{f}</Fragment>)}</p>}
            </Speech>
          )}
          {step === last && (
            <>
              <p className="answer"><span>答え</span><strong>{problem.answer.text}</strong></p>
              <Speech className="point" title="ポイント">
                <p><RichText text={problem.point} problem={problem} /></p>
              </Speech>
              <div className="marks" role="group" aria-label="学習の印">
                <button aria-pressed={mark === 'ok'} onClick={() => onMark('ok')}>わかった</button>
                <button aria-pressed={mark === 'again'} onClick={() => onMark('again')}>もう一回</button>
              </div>
            </>
          )}
        </div>
      </section>

      {step === last && problem.explore && (
        <Explore problem={problem} overrides={overrides} onReset={reset} changed={turn !== FRONT}
          onChange={(o) => { seek(1); setOverrides(o); }} />
      )}

      <nav className="controls" aria-label="解説の操作">
        {thinking ? (
          <>
            <button onClick={() => setHints(hints + 1)} disabled={hints >= problem.hints.length}>
              {hints === 0 ? 'ヒント' : hints < problem.hints.length ? '次のヒント' : 'ヒントはここまで'}
            </button>
            <button className="primary" onClick={next}>解き方を見る</button>
          </>
        ) : (
          <>
            <button onClick={back}>前へ</button>
            <button onClick={() => { reset(); start(duration(step)); }}>もう一度</button>
            {step < last ? (
              <button className="primary" onClick={next}>次へ</button>
            ) : (
              <a className="button primary" href="#/">問題をえらぶ</a>
            )}
          </>
        )}
      </nav>
    </main>
  );
}

/** にゃんタコのセリフ */
function Speech({ className, title, children }: { className: string; title: string; children: ReactNode }) {
  return (
    <div className={`speech ${className}`}>
      {/* 足をCSSで揺らせるよう、画像ではなくSVGのまま埋め込む */}
      <div className="nyantako" dangerouslySetInnerHTML={{ __html: nyantako }} />
      <div className="bubble">
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

type PlayerProps = { position: number; playing: boolean; onPlay: () => void; onPause: () => void; onSeek: (x: number) => void };

/** 今のステップの動きを、止めたり、好きな場所から見たりする */
function Player({ position, playing, onPlay, onPause, onSeek }: PlayerProps) {
  return (
    <div className="player" role="group" aria-label="動きの再生">
      <button aria-label={playing ? '一時停止' : '再生'} onClick={playing ? onPause : onPlay}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d={playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2.5v15l12-7.5z'} />
        </svg>
      </button>
      <input type="range" min={0} max={1} step={0.01} value={position}
        aria-label="再生する場所" aria-valuetext={`${Math.round(position * 100)}%`}
        // つまみをつかんだ時点で止め、指と再生が引っぱり合わないようにする
        onPointerDown={onPause} onChange={(e) => onSeek(Number(e.target.value))} />
    </div>
  );
}

type ExploreProps = { problem: Problem; overrides: Params; changed: boolean; onChange: (o: Params) => void; onReset: () => void };

function Explore({ problem, overrides, changed, onChange, onReset }: ExploreProps) {
  const { params, readouts } = problem.explore!;
  const values = { ...stateAt(problem, problem.steps.length - 1).params, ...overrides };
  return (
    <section className="explore">
      <div className="explore-head">
        <h2>動かしてみよう</h2>
        <button onClick={onReset} disabled={!changed && Object.keys(overrides).length === 0}>もとにもどす</button>
      </div>
      <div className="sliders">
        {params.map((id) => {
          const p = problem.params[id]!;
          return (
            <label key={id}>
              <span><RichText text={p.label!} />{p.unit && <b> {formatNumber(values[id]!)}{p.unit}</b>}</span>
              <input
                type="range" min={p.min} max={p.max} step={p.step ?? 'any'} value={values[id]}
                onChange={(e) => onChange({ ...overrides, [id]: Number(e.target.value) })}
              />
            </label>
          );
        })}
      </div>
      {readouts.map((r) => (
        <p className="readout" key={r.label}>
          <RichText text={r.label} /> <strong>{formatNumber(measureAt(problem, r.value, values))}{r.unit}</strong>
        </p>
      ))}
    </section>
  );
}
