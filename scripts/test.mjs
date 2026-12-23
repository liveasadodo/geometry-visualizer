// Windowsでは、作業フォルダーが小文字のドライブ名(c:\)で渡されるとVitestが二重に読み込まれて失敗する。
// VS Codeのターミナルなどで起こるため、大文字にそろえてから起動する。
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase());
const { status } = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)],
  { cwd: root, stdio: 'inherit' },
);
process.exit(status ?? 1);
