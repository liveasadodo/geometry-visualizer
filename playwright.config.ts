import { defineConfig } from '@playwright/test';

// iPadのSafariと同じWebKitと、Androidや PCのChromeと同系統のEdge(Windowsに標準で入っている)で確かめる
const edge = (name: string, width: number, height: number, hasTouch = false) => ({
  name,
  use: { channel: 'msedge', viewport: { width, height }, hasTouch },
});
const ipad = (name: string, width: number, height: number) => ({
  name,
  use: { browserName: 'webkit' as const, viewport: { width, height }, hasTouch: true, deviceScaleFactor: 2 },
});

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // 増やすとブラウザーの起動が重なり、かえって遅く不安定になる
  workers: 3,
  projects: [
    ipad('ipad-landscape', 1180, 820),
    ipad('ipad-portrait', 820, 1180),
    edge('android', 800, 1280, true),
    edge('phone', 375, 720, true),
    // ブラウザーのアドレス欄などを除いた、横向きの表示域
    edge('phone-landscape', 780, 310, true),
    edge('pc', 1280, 800),
  ],
});
