import { describe, expect, it } from 'vitest';
import { makeCamera, revolveVolume, revolveWire, solidVolume, solidWire, type SpacePoints, type Vec3 } from '../src/geometry/space';
import { distance, polygonArea } from '../src/geometry/vec';

const cube: SpacePoints = Object.fromEntries(
  [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`v${i}`, [i & 1, (i >> 1) & 1, i >> 2] as Vec3]),
);
const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].map((f) => f.map((i) => `v${i}`));

describe('多面体', () => {
  it('立方体は、どの向きから見ても、最も奥の頂点に集まる3本だけが破線になる(T11)', () => {
    for (let yaw = 5; yaw < 360; yaw += 10) for (const pitch of [-70, -20, 20, 70]) {
      const cam = makeCamera(yaw, pitch, [0.5, 0.5, 0.5]);
      const wire = solidWire(faces, cube, cam);
      expect(wire.hidden).toHaveLength(3);
      expect(wire.visible).toHaveLength(9);
      const farthest = Object.values(cube).reduce((a, b) => (cam.depth(b) > cam.depth(a) ? b : a));
      for (const line of wire.hidden) {
        expect(Math.min(...line.map((p) => distance(p, cam.project(farthest))))).toBeLessThan(1e-9);
      }
    }
  });
  it('体積', () => expect(solidVolume(faces, cube)).toBeCloseTo(1, 9));
  it('閉じていない立体と、へこんだ立体を拒む', () => {
    expect(() => solidVolume(faces.slice(1), cube)).toThrow('閉じて');
    expect(() => solidVolume(faces, { ...cube, v7: [0.2, 0.2, 0.2] })).toThrow();
  });
});

describe('回転体', () => {
  const cylinder: [number, number][] = [[0, 0], [3, 0], [3, 4], [0, 4]];
  it('円柱: 上の円は全部見え、下の円は半分だけ見える', () => {
    const cam = makeCamera(0, 20, [0, 0, 0]);
    const wire = revolveWire(cylinder, 360, cam);
    const len = (ls: (readonly (readonly [number, number])[])[]) =>
      ls.flatMap((l) => l.slice(1).map((p, i) => distance(p, l[i]!))).reduce((a, b) => a + b, 0);
    const ring = len(wire.hidden) * 2; // 楕円1周
    expect(len(wire.visible)).toBeCloseTo(ring * 1.5 + 2 * 4 * Math.cos((20 * Math.PI) / 180), 1);
    expect(polygonArea(wire.fill[0]!)).toBeGreaterThan(0);
  });
  it('円すいの体積(円周率3.14)', () => expect(revolveVolume([[0, 0], [3, 0], [0, 4]])).toBeCloseTo(37.68, 9));
});
