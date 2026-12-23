import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

// iPad向けにWebへ置いた場合。一度開けば、通信なしでも開ける。
// GitHub Pagesと同じく、下の階層(/geometry-visualizer/)に置く
const BASE = '/geometry-visualizer/';
let server: Server;
test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url !== BASE && req.url !== `${BASE}sw.js`) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const js = req.url.endsWith('sw.js');
    res.setHeader('content-type', js ? 'text/javascript' : 'text/html; charset=utf-8');
    res.end(readFileSync(js ? 'dist/sw.js' : 'dist/index.html'));
  });
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test('Webに置いた場合、2回目からはサーバーなしで開ける', async ({ page, browserName }) => {
  const url = `http://localhost:${(server.address() as AddressInfo).port}${BASE}`;
  await page.goto(url);
  const supported = await page.evaluate(() => 'serviceWorker' in navigator);
  test.skip(!supported, `この${browserName}はService Workerに対応していない`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }));
    }
  });
  // サーバーそのものを止める
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
  await page.goto(`${url}#/p/a1`);
  await page.reload();
  await expect(page.getByRole('button', { name: '解き方を見る' })).toBeVisible();
});
