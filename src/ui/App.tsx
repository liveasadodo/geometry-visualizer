import { useEffect, useMemo, useState } from 'react';
import { problems } from '../content';
import { load, save, type Mark, type Saved } from '../progress/store';
import { Figure } from '../render/Figure';
import { buildScene, THINKING } from '../scene/scene';
import type { Field, Problem } from '../schema/problem';
import { ProblemScreen } from './ProblemScreen';
import { Furigana, RichText } from './RichText';

const FIELDS: [Field, string][] = [
  ['area', '面積と比'],
  ['angle', '角度'],
  ['motion', '図形の移動'],
  ['solid', '立体図形'],
];
const MARKS: Record<Mark, string> = { seen: '見た', ok: 'わかった', again: 'もう一回' };

const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
};

export function App() {
  const id = useHash().match(/^#\/p\/([^/]+)$/)?.[1];
  const problem = problems.find((p) => p.id === id);
  const [saved, setSaved] = useState<Saved>(load);
  const { furigana, marks } = saved;

  useEffect(() => save(saved), [saved]);
  useEffect(() => {
    document.title = problem ? `${problem.title} | うごく図形` : 'うごく図形';
    window.scrollTo(0, 0);
  }, [problem]);

  const setMark = (pid: string, mark: Mark) =>
    setSaved((s) => {
      // 「見た」は、自分で選んだ印を上書きしない
      if (mark === 'seen' && s.marks[pid]) return s;
      return { ...s, marks: { ...s.marks, [pid]: mark } };
    });

  return (
    <Furigana value={furigana}>
      <header className="top">
        {id ? <a className="home" href="#/">一覧へ</a> : null}
        <h1>{problem ? <RichText text={problem.title} /> : 'うごく図形'}</h1>
        <label className="switch">
          <input
            type="checkbox" checked={furigana}
            onChange={(e) => { const on = e.target.checked; setSaved((s) => ({ ...s, furigana: on })); }}
          />
          ふりがな
        </label>
      </header>
      {problem ? (
        <ProblemScreen key={problem.id} problem={problem} mark={marks[problem.id]} onMark={(m) => setMark(problem.id, m)} />
      ) : id ? (
        <NotFound />
      ) : (
        <Home marks={marks} />
      )}
    </Furigana>
  );
}

function NotFound() {
  return (
    <main className="message">
      <p>問題が見つかりません。</p>
      <a className="button primary" href="#/">問題をえらぶ</a>
    </main>
  );
}

function Home({ marks }: { marks: Record<string, Mark> }) {
  return (
    <main className="list">
      {FIELDS.map(([field, name]) => {
        const items = problems.filter((p) => p.field === field);
        if (items.length === 0) return null;
        return (
          <section key={field}>
            <h2>{name}</h2>
            <ul>
              {items.map((p) => <li key={p.id}><Card problem={p} mark={marks[p.id]} /></li>)}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

function Card({ problem, mark }: { problem: Problem; mark: Mark | undefined }) {
  const shapes = useMemo(() => buildScene(problem, THINKING, 1), [problem]);
  return (
    <a href={`#/p/${problem.id}`}>
      <Figure shapes={shapes} view={problem.view} title={problem.title} mini />
      <span className="card-title"><RichText text={problem.title} /></span>
      <small>
        <span aria-label={`難しさ ${problem.level}`}>難しさ {'★'.repeat(problem.level)}{'☆'.repeat(3 - problem.level)}</span>
        {mark && <span className={`mark ${mark}`}>{MARKS[mark]}</span>}
      </small>
    </a>
  );
}
