import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { figure, noOverflow, offlineOnly, open, press, settled, textApart, textInside } from './helpers';

offlineOnly();
// 動きを省き、各ステップの結果の図だけを見る
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const file of readdirSync('content/problems')) {
  const id = file.replace('.json', '');
  test(`${id}: 全ステップを進み、同じ図をたどって戻れる`, async ({ page }, info) => {
    await open(page, id);
    const seen: string[] = [];
    const check = async () => {
      await settled(page);
      seen.push(await figure(page));
      await noOverflow(page);
      await textInside(page);
      await textApart(page);
      await page.screenshot({ path: `test-results/shots/${id}/${info.project.name}-${seen.length - 1}.png`, scale: 'css' });
    };
    await check();
    await press(page, '解き方を見る');
    await expect(page.locator('.step')).toBeInViewport({ ratio: 1 });
    await check();
    const next = page.getByRole('button', { name: '次へ', exact: true });
    while (await next.isVisible()) {
      await next.click();
      await expect(page.locator('.step h2')).toContainText(`解き方 ${seen.length}/`);
      await expect(page.locator('.step')).toBeInViewport({ ratio: 1 });
      await check();
    }
    await expect(page.locator('.answer')).toBeVisible();

    // スライダーの両端でも、文字が切れない
    for (const slider of await page.locator('.explore input').all()) {
      for (const end of ['min', 'max'] as const) {
        await slider.fill((await slider.getAttribute(end))!);
        await textInside(page);
      }
      await press(page, 'もとにもどす');
    }
    for (let i = seen.length - 1; i >= 0; i--) {
      // 図の枠の大きさが変わるステップでは、描き直しが済むのを待つ
      await expect.poll(async () => (await figure(page)) === seen[i], { message: `ステップ${i}` }).toBe(true);
      if (i > 0) await press(page, '前へ');
    }
  });
}
