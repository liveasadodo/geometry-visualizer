import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// 配布するファイルそのものを、サーバーなしで開く(N2)。ドライブ名の大小は環境で変わるので、比べる時は区別しない
export const APP = pathToFileURL('dist/index.html').href;

/** 通信を切り、HTML以外の要求が1つもないことを確かめる(N2、N6) */
export function offlineOnly() {
  let requests: string[] = [];
  let errors: string[] = [];
  test.beforeEach(async ({ page, context }) => {
    requests = [];
    errors = [];
    await context.setOffline(true);
    page.on('request', (r) => requests.push(r.url()));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  });
  test.afterEach(() => {
    expect(requests.filter((u) => !u.startsWith('data:') && u.split('#')[0]!.toLowerCase() !== APP.toLowerCase())).toEqual([]);
    expect(errors).toEqual([]);
  });
}

export const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
export const figure = (page: Page) => page.locator('.figure svg').innerHTML();

/** 画面の準備ができてから操作を始める */
export async function open(page: Page, id: string) {
  await page.goto(`${APP}#/p/${id}`);
  await expect(page.getByRole('button', { name: '解き方を見る' })).toBeVisible();
}
/** 図の文字が枠からはみ出して切れていないこと */
export async function textInside(page: Page) {
  const cut = await page.locator('.figure').evaluate((f) => {
    const o = f.getBoundingClientRect();
    return [...f.querySelectorAll('text')].filter((t) => {
      const r = t.getBoundingClientRect();
      return r.left < o.left || r.right > o.right || r.top < o.top || r.bottom > o.bottom;
    }).map((t) => t.textContent);
  });
  expect(cut).toEqual([]);
}

/** 図の文字どうしが重なっていないこと。文字の枠には上下左右の余白があるので、その分は許す */
export async function textApart(page: Page) {
  const pairs = await page.locator('.figure').evaluate((f) => {
    const all = [...f.querySelectorAll('text')].map((t) => ({ s: t.textContent, r: t.getBoundingClientRect() }));
    return all.flatMap((a, i) => all.slice(i + 1).filter((b) =>
      Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 3 &&
      Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 8,
    ).map((b) => `${a.s}と${b.s}`));
  });
  expect.soft(pairs, '文字の重なり').toEqual([]);
}

export async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}
/** アニメーションが終わり、図が止まるのを待つ */
export async function settled(page: Page) {
  let before = '';
  await expect.poll(async () => {
    const now = await figure(page);
    const same = now === before;
    before = now;
    return same;
  }, { intervals: [150] }).toBe(true);
}

