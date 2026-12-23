import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Vec } from '../geometry/vec';
import type { Shape, Turn } from '../scene/scene';

type Props = {
  shapes: Shape[];
  view: readonly [number, number, number, number];
  title: string;
  /** 一覧用の小さな図。文字を省く */
  mini?: boolean;
  /** 立体の向きを変える操作。平面の問題では渡さない */
  onTurn?: (change: Turn) => void;
};

const DIRS: Record<string, Vec> = {
  n: [0, 1], ne: [0.75, 0.75], e: [1, 0], se: [0.75, -0.75],
  s: [0, -1], sw: [-0.75, -0.75], w: [-1, 0], nw: [-0.75, 0.75],
};

/** 点の名前と長さの文字が入る余白(px) */
const PAD = { x: 46, top: 40, bottom: 40 };
const MINI_PAD = { x: 8, top: 8, bottom: 8 };
const KEYS: Record<string, Turn> = {
  ArrowLeft: { yaw: 10, pitch: 0 }, ArrowRight: { yaw: -10, pitch: 0 },
  ArrowUp: { yaw: 0, pitch: -10 }, ArrowDown: { yaw: 0, pitch: 10 },
};

/** 図を枠いっぱいに拡大して描く。文字の大きさは、図の縮尺によらず一定に保つ */
export function Figure({ shapes, view, title, mini = false, onTurn }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Vec | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = mini ? MINI_PAD : PAD;
  const [x0, y0, x1, y1] = view;
  const w = Math.max(1, size.w - pad.x * 2);
  const h = Math.max(1, size.h - pad.top - pad.bottom);
  const k = Math.min(w / (x1 - x0), h / (y1 - y0));
  const ox = pad.x + (w - k * (x1 - x0)) / 2;
  const oy = pad.top + (h - k * (y1 - y0)) / 2;
  const px = ([x, y]: Vec): Vec => [ox + (x - x0) * k, oy + (y1 - y) * k];

  const turning = onTurn && {
    tabIndex: 0,
    'aria-label': `${title}の図。矢印キーで向きを変えられます`,
    onPointerDown: (e: PointerEvent) => {
      drag.current = [e.clientX, e.clientY];
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      if (!drag.current) return;
      const [x, y] = drag.current;
      drag.current = [e.clientX, e.clientY];
      onTurn({ yaw: (x - e.clientX) * 0.5, pitch: (e.clientY - y) * 0.5 });
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
    onKeyDown: (e: KeyboardEvent) => {
      const change = KEYS[e.key];
      if (!change) return;
      e.preventDefault();
      e.stopPropagation(); // ステップの移動には使わせない
      onTurn(change);
    },
  };

  return (
    <div className={`figure${mini ? ' mini' : ''}${onTurn ? ' turnable' : ''}`} ref={box}
      style={{ '--ratio': (y1 - y0) / (x1 - x0) } as CSSProperties} role={onTurn ? 'group' : undefined} {...turning}>
      {size.w > 0 && (
        <svg width={size.w} height={size.h} role="img" aria-label={`${title}の図`} aria-hidden={mini || undefined}>
          {shapes.map((s) => (
            <g key={s.id} data-id={s.id} opacity={s.opacity}>
              <ShapeView s={s} px={px} mini={mini} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

const pathOf = (pts: Vec[], px: (p: Vec) => Vec) =>
  pts.map((p) => px(p).map((v) => v.toFixed(2)).join()).join(' ');

function ShapeView({ s, px, mini }: { s: Shape; px: (p: Vec) => Vec; mini: boolean }) {
  switch (s.kind) {
    case 'polygon':
      return <polygon className={`poly c-${s.color}`} points={pathOf(s.points, px)} strokeDasharray={s.dash ? '7 6' : undefined} />;
    case 'curve':
      return <polyline className={`seg c-${s.color}`} points={pathOf(s.points, px)} />;
    case 'segment': {
      const [a, b] = [px(s.from), px(s.to)];
      return (
        <g className={`seg c-${s.color}`}>
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeDasharray={s.dash ? '9 6' : undefined} />
          {s.parallel && <Midmark a={a} b={b} d="M-6 -7 L4 0 L-6 7" />}
          {s.ticks > 0 && <Midmark a={a} b={b} d={Array.from({ length: s.ticks }, (_, i) => `M${(i - (s.ticks - 1) / 2) * 6} -8 v16`).join(' ')} />}
        </g>
      );
    }
    case 'dot': {
      const [x, y] = px(s.at);
      return <circle className={`dot c-${s.color}`} cx={x} cy={y} r={mini ? 3.5 : s.color === 'base' ? 5 : 7} />;
    }
    case 'wire':
      return (
        <g className={`wire c-${s.color}`}>
          {s.wire.fill.map((f, i) => <polygon key={i} className="face" points={pathOf(f, px)} />)}
          {s.wire.hidden.map((l, i) => <polyline key={i} className="hidden-line" points={pathOf(l, px)} />)}
          {s.wire.visible.map((l, i) => <polyline key={i} points={pathOf(l, px)} />)}
        </g>
      );
    default:
      return mini ? null : <Annotation s={s} px={px} />;
  }
}

/** 文字を含む部品 */
function Annotation({ s, px }: { s: Shape; px: (p: Vec) => Vec }) {
  switch (s.kind) {
    case 'label': {
      const [x, y] = px(s.at);
      const [dx, dy] = typeof s.dir === 'string' ? DIRS[s.dir]! : s.dir;
      return <Text className="name" x={x + dx * 17} y={y - dy * 17}>{s.text}</Text>;
    }
    case 'dimension':
      return <Dimension a={px(s.from)} b={px(s.to)} text={s.text} />;
    case 'angle':
      return <Angle o={px(s.at)} a={px(s.from)} b={px(s.to)} s={s} />;
    case 'graph': {
      const [o, x, y] = [px(s.origin), px(s.xEnd), px(s.yEnd)];
      const end = px(s.curve.at(-1)!);
      return (
        <g className={`graph c-${s.color}`}>
          <path className="axis" d={`M${y[0]} ${y[1] - 8} L${o.join()} L${x[0] + 8} ${x[1]}`} />
          {s.guide && <line className="guide" x1={px(s.guide[0])[0]} y1={px(s.guide[0])[1]} x2={px(s.guide[1])[0]} y2={px(s.guide[1])[1]} />}
          <polyline className="line" points={pathOf(s.curve, px)} />
          <circle className="dot" cx={end[0]} cy={end[1]} r={5} />
          {s.xTicks.map((t) => <Text key={t.text} x={px(t.at)[0]} y={px(t.at)[1] + 14}>{t.text}</Text>)}
          {s.yTicks.map((t) => <Text key={t.text} x={px(t.at)[0] - 14} y={px(t.at)[1]}>{t.text}</Text>)}
          <Text x={x[0] + 20} y={x[1]}>{s.xLabel}</Text>
          <Text x={y[0]} y={y[1] - 18}>{s.yLabel}</Text>
        </g>
      );
    }
    default:
      return null;
  }
}

function Text(p: { x: number; y: number; children: string; className?: string }) {
  return <text className={p.className} x={p.x} y={p.y} dy="0.35em" textAnchor="middle">{p.children}</text>;
}

/** 線分の真ん中の印。平行の矢じりや、等しい長さの印に使う */
function Midmark({ a, b, d }: { a: Vec; b: Vec; d: string }) {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return null;
  const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return <path className="midmark" d={d} transform={`translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${deg})`} />;
}

function Angle({ o, a, b, s }: { o: Vec; a: Vec; b: Vec; s: Extract<Shape, { kind: 'angle' }> }) {
  const r = 26 * s.size;
  const unit = (p: Vec): Vec => {
    const d = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1;
    return [(p[0] - o[0]) / d, (p[1] - o[1]) / d];
  };
  const [u, v] = [unit(a), unit(b)];
  const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0;
  // 2辺の真ん中の向き。一直線に近いときは、辺に垂直な向きを使う
  let m: Vec = [u[0] + v[0], u[1] + v[1]];
  const len = Math.hypot(...m);
  m = len < 1e-3 ? [-u[1], u[0]] : [m[0] / len, m[1] / len];
  const at = (p: Vec, d: number) => `${o[0] + p[0] * d} ${o[1] + p[1] * d}`;
  return (
    <g className={`angle c-${s.color}`}>
      <path d={s.right
        ? `M${at(u, 14)} L${at([u[0] + v[0], u[1] + v[1]], 14)} L${at(v, 14)}`
        : `M${at(u, r)} A${r} ${r} 0 0 ${sweep} ${at(v, r)}`} />
      {s.text && <Text x={o[0] + m[0] * (r + 17)} y={o[1] + m[1] * (r + 13)}>{s.text}</Text>}
    </g>
  );
}

/** 教科書と同じ、破線の弧で示す長さ。a→b の右側にふくらむ */
function Dimension({ a, b, text }: { a: Vec; b: Vec; text: string }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1) return null;
  const n: Vec = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  const mid: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const depth = Math.min(26, 10 + len * 0.12);
  // 2次ベジエの頂点は、制御点までの半分の深さになる
  const c: Vec = [mid[0] + n[0] * depth * 2, mid[1] + n[1] * depth * 2];
  return (
    <g className="dimension">
      <path d={`M${a.join()} Q${c.join()} ${b.join()}`} />
      <Text x={mid[0] + n[0] * depth} y={mid[1] + n[1] * depth}>{text}</Text>
    </g>
  );
}
