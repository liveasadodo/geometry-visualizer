import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/** JavaScriptとCSSをHTMLに埋め込み、サーバーなしで開ける1ファイルにする */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') throw new Error('index.html がありません');
      let page = String(html.source);
      const inline = (file: string, tag: RegExp, replacement: string) => {
        if (!tag.test(page)) throw new Error(`${file} の読み込み箇所が見つかりません`);
        // 置き換え文字列の $ が特別扱いされないよう、関数で渡す
        page = page.replace(tag, () => replacement);
        delete bundle[file];
      };
      for (const [file, item] of Object.entries(bundle)) {
        const name = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (item.type === 'chunk') {
          const code = item.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          inline(file, new RegExp(`<script[^>]*src="[^"]*${name}"[^>]*></script>`), `<script type="module">${code}</script>`);
        } else if (file.endsWith('.css')) {
          inline(file, new RegExp(`<link[^>]*href="[^"]*${name}"[^>]*>`), `<style>${String(item.source)}</style>`);
        }
      }
      const rest = Object.keys(bundle).filter((f) => f !== 'index.html');
      if (rest.length > 0) throw new Error(`HTMLに埋め込めないファイルがあります: ${rest.join(', ')}`);
      html.source = page;
      // Webに置いた時だけ使う。内容が変わると名前も変わり、古い控えが消える
      const version = createHash('sha256').update(page).digest('hex').slice(0, 12);
      const worker = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), singleFile()],
  test: { include: ['tests/**/*.test.ts'] },
});
