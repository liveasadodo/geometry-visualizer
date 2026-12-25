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

test('動きを一時停止し、スライダーで好きな場所を見られる(R3.9)', async ({ page }) => {
  await open(page, 'c1');
  const slider = page.getByLabel('再生する場所');
  const play = page.getByRole('button', { name: '再生', exact: true });
  const at = async () => Number(await slider.inputValue());
  await expect(slider).toHaveCount(0);
  // ステップ1は、6秒かけて動く
  await press(page, '解き方を見る');
  await page.waitForTimeout(500);
  await press(page, '一時停止');
  const stopped = await figure(page);
  const position = await at();
  expect(position).toBeGreaterThan(0);
  expect(position).toBeLessThan(1);
  await page.waitForTimeout(300);
  expect(await figure(page)).toBe(stopped);

  // 止めた場所から続ける
  await play.click();
  await expect.poll(at).toBeGreaterThan(position);
  // 再生中に動かすと、その場所で止まる
  await slider.fill('0.5');
  await expect(play).toBeVisible();
  const half = await figure(page);
  await slider.press('ArrowRight');
  expect(await at()).toBeCloseTo(0.51);
  expect(await figure(page)).not.toBe(half);
  await slider.fill('0.5');
  expect(await figure(page)).toBe(half);

  // 終わりまで進むと止まり、もう一度押すと最初から動く
  await slider.fill('0.95');
  await play.click();
  await expect.poll(at).toBe(1);
  await expect(play).toBeVisible();
  await play.click();
  expect(await at()).toBeLessThan(0.5);
  await press(page, '一時停止');

  // 途中で止めても、次のステップは最初から動く
  await press(page, '次へ');
  await expect.poll(at).toBe(1);
});

test('最後のステップで値を動かした後も、再生では問題どおりの図になる(R3.9)', async ({ page }) => {
  await open(page, 'a1');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await settled(page);
  const end = await figure(page);
  await page.getByLabel(/小さい正方形の1辺/).fill('9');
  expect(await figure(page)).not.toBe(end);
  await press(page, '再生');
  await expect(page.getByRole('button', { name: '再生', exact: true })).toBeVisible();
  expect(await figure(page)).toBe(end);
});

test('横向きのスマートフォンでは、左に図、右に解説とボタンが並ぶ(N3)', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 310 });
  await open(page, 'a1');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  const box = async (s: string) => (await page.locator(s).boundingBox())!;
  const stage = await box('.stage');
  for (const s of ['.panel', '.explore', '.controls']) {
    expect((await box(s)).x, s).toBeGreaterThanOrEqual(stage.x + stage.width - 1);
  }
  // 右側を下までスクロールしても、図とボタンは見えたまま
  await page.getByLabel(/頂点/).scrollIntoViewIfNeeded();
  await expect(page.getByLabel(/頂点/)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.stage')).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('.controls')).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: `test-results/shots/${test.info().project.name}-landscape-explore.png` });
  // 縦に戻すと、上に図、下に解説が並ぶ
  await page.setViewportSize({ width: 375, height: 720 });
  await expect.poll(async () => (await box('.panel')).y - (await box('.stage')).y).toBeGreaterThan(100);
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
  // 自分で再生を押した時は動く
  await press(page, '再生');
  await expect(page.getByRole('button', { name: '一時停止' })).toBeVisible();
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

test('にゃんタコの足が揺れる。動きを減らす設定では止まる(R3.10、N5)', async ({ page }) => {
  await open(page, 'a1');
  await press(page, '解き方を見る');
  const leg = page.locator('.step .leg1').first();
  const pose = () => leg.evaluate((e) => getComputedStyle(e).transform);
  const before = await pose();
  await expect.poll(pose).not.toBe(before);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await pose()).toBe('none');
});
