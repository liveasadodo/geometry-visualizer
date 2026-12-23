import { expect, test } from '@playwright/test';
import { APP, figure, noOverflow, offlineOnly, open, press, settled, textInside } from './helpers';

offlineOnly();

test('考える → ヒント → 解説 → 答え → 図を動かす', async ({ page }, info) => {
  const shot = async (n: string) => {
    await settled(page);
    await noOverflow(page);
    await textInside(page);
    await page.screenshot({ path: `test-results/shots/${info.project.name}-${n}.png` });
  };

  await page.goto(APP);
  await noOverflow(page);
  await page.screenshot({ path: `test-results/shots/${info.project.name}-home.png`, fullPage: true });
  await page.getByRole('link', { name: /ならんだ正方形/ }).click();
  await expect(page.getByText('答え', { exact: true })).toHaveCount(0);
  await expect(page.locator('[data-id=cf]')).toHaveCount(0);
  await shot('0-think');
  await press(page, 'ヒント');
  await press(page, '次のヒント');
  await expect(page.getByRole('button', { name: 'ヒントはここまで' })).toBeDisabled();
  await shot('1-hint');

  await press(page, '解き方を見る');
  await shot('2-step1');
  await press(page, '次へ');
  await expect(page.locator('ruby', { hasText: '補助線' })).toBeVisible();
  await shot('3-step2');
  const step2 = await figure(page);

  await press(page, '次へ');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `test-results/shots/${info.project.name}-4-moving.png` });
  await settled(page);
  await press(page, '前へ');
  expect(await figure(page)).toBe(step2);

  // 動いている途中でも、待たずに次へ進める
  await press(page, '次へ');
  await press(page, '次へ');
  await expect(page.getByText('解き方 4/4')).toBeVisible();
  await expect(page.locator('.answer')).toContainText('50cm²');
  await expect(page.locator('.step')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.answer')).toBeInViewport({ ratio: 1 });
  await shot('5-last');

  const end = await figure(page);
  await page.getByLabel(/小さい正方形の1辺/).fill('9');
  await page.getByLabel(/頂点/).fill('0.3');
  await expect(page.locator('.readout')).toContainText('50cm²');
  await shot('6-explore');
  expect(await figure(page)).not.toBe(end);
  await press(page, 'もとにもどす');
  expect(await figure(page)).toBe(end);
});

test('ボタンは44px以上。矢印キーで前後に動ける', async ({ page }) => {
  await open(page, 'a1');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByText('解き方 4/4')).toBeVisible();
  for (const b of await page.locator('button, .button, summary, input[type=range], .home, .switch').all()) {
    if (!(await b.isVisible())) continue;
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height), await b.innerText()).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('解き方 3/4')).toBeVisible();
});

test('ふりがなの設定が次回も残る', async ({ page }) => {
  await open(page, 'a1');
  await press(page, '解き方を見る');
  await expect(page.locator('rt').first()).toBeVisible();
  await page.getByLabel('ふりがな').uncheck();
  await expect(page.locator('rt')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('ふりがな')).not.toBeChecked();
});

test('動きを減らす設定では、すぐに結果の図になる', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'a1');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByText('解き方 3/4')).toBeVisible();
  const now = await figure(page);
  await page.waitForTimeout(400);
  expect(await figure(page)).toBe(now);
});

test('ない問題のURLでは、ホームへ戻れる', async ({ page }) => {
  await page.goto(`${APP}#/p/none`);
  await expect(page.getByText('問題が見つかりません')).toBeVisible();
  await page.getByRole('link', { name: '問題をえらぶ' }).click();
  await expect(page.getByRole('heading', { name: '面積と比' })).toBeVisible();
});

test('キーを連打しても、入力が抜けない', async ({ page }) => {
  await open(page, 'a1');
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  });
  await expect(page.getByText('解き方 3/4')).toBeVisible();
});

test('学習の印が、一覧に残る(R6)', async ({ page }) => {
  await page.goto(APP);
  const card = page.getByRole('link', { name: /葉っぱの形/ });
  await expect(card.locator('.mark')).toHaveCount(0);
  await card.click();
  await expect(page.getByRole('button', { name: '解き方を見る' })).toBeVisible();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.answer')).toContainText('57cm²');
  await page.getByRole('link', { name: '一覧へ' }).click();
  await expect(card.locator('.mark')).toHaveText('見た');
  await card.click();
  await press(page, '解き方を見る');
  for (let i = 0; i < 3; i++) await press(page, '次へ');
  await press(page, 'わかった');
  await page.goto(APP);
  await page.reload();
  await expect(card.locator('.mark')).toHaveText('わかった');
});

test('端末に保存できなくても、最後まで使える(R6.3)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await open(page, 'a1');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.answer')).toContainText('50cm²');
  await page.getByRole('link', { name: '一覧へ' }).click();
  await expect(page.locator('.mark')).toHaveText('見た');
});

test('立体の向きを、なぞる・矢印キーで変えて戻せる(R4.4)', async ({ page }) => {
  await open(page, 'd1');
  const before = await figure(page);
  const box = (await page.locator('.figure').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  expect(await figure(page)).not.toBe(before);
  await press(page, '向きをもどす');
  expect(await figure(page)).toBe(before);
  await page.locator('.figure').focus();
  await page.keyboard.press('ArrowRight');
  expect(await figure(page)).not.toBe(before);
  await expect(page.getByRole('button', { name: '解き方を見る' })).toBeVisible();
});
