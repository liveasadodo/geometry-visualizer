import changelog from '../content/changelog.json';
import glossary from '../content/glossary.json';
import { loadProblems } from './schema/load';

// ファイルを置くだけで問題が増えるよう、フォルダーごと読み込む
const files = import.meta.glob('../content/problems/*.json', { eager: true, import: 'default' });

export const problems = loadProblems(files);
/** 新しい順。先頭が今のバージョン */
export { changelog, glossary };
