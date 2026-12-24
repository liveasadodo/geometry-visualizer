import { expect, test } from '@playwright/test';
import changelog from '../content/changelog.json' with { type: 'json' };
import { APP, noOverflow, offlineOnly } from './helpers';

offlineOnly();

test('バージョン番号から、変更履歴とライセンスを見られる(R8)', async ({ page }, info) => {
  await page.goto(APP);
  const link = page.getByRole('link', { name: `v${changelog[0]!.version}` });
  // タイトルのすぐ右にある
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  const box = (await link.boundingBox())!;
  expect(box.x - (title.x + title.width)).toBeGreaterThanOrEqual(0);
  expect(box.x - (title.x + title.width)).toBeLessThan(30);
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `test-results/shots/${info.project.name}-version.png` });

  await link.click();
  await expect(page).toHaveTitle('変更履歴 | 図形問題');
  await expect(page.getByRole('columnheader')).toHaveText(['バージョン番号', '変更日', '変更内容']);
  await expect(page.locator('tbody tr')).toHaveCount(changelog.length);
  await expect(page.locator('tbody tr').first()).toContainText(changelog[0]!.changes[0]!);
  await noOverflow(page);
  await page.screenshot({ path: `test-results/shots/${info.project.name}-changelog.png`, fullPage: true });

  for (const name of ['React', 'React DOM', 'Scheduler', 'Zod']) {
    const item = page.locator('.credits details', { has: page.getByText(new RegExp(`^${name} \\d`)) });
    await item.locator('summary').click();
    await expect(item.locator('pre')).toContainText('Copyright (c)');
    await expect(item.locator('pre')).toContainText('Permission is hereby granted');
  }
  await noOverflow(page);
  await page.getByRole('link', { name: '一覧へ' }).click();
  await expect(link).toBeVisible();
});
