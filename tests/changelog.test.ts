import { expect, it } from 'vitest';
import changelog from '../content/changelog.json';

it('バージョン番号は1つずつ上がり、新しい順に並ぶ(R8.1)', () => {
  const versions = changelog.map((r) => {
    expect(r.version).toMatch(/^[1-9]\d*\.(0|[1-9]\d*)$/);
    return r.version.split('.').map(Number) as [number, number];
  });
  versions.slice(0, -1).forEach(([major, minor], i) => {
    const [a, b] = versions[i + 1]!;
    expect([`${a}.${b + 1}`, `${a + 1}.0`], `v${a}.${b} の次`).toContain(`${major}.${minor}`);
  });
});
it('変更日は正しい日付で、新しい順に並び、変更内容がある(R8.3)', () => {
  const dates = changelog.map((r) => r.date);
  for (const d of dates) expect(new Date(d).toISOString().slice(0, 10)).toBe(d);
  expect(dates).toEqual([...dates].sort().reverse());
  for (const r of changelog) expect(r.changes.length, r.version).toBeGreaterThan(0);
});
