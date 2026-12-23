import glossary from '../content/glossary.json';
import { loadProblems } from './schema/load';

// ファイルを置くだけで問題が増えるよう、フォルダーごと読み込む
const files = import.meta.glob('../content/problems/*.json', { eager: true, import: 'default' });

export const problems = loadProblems(files);
export { glossary };
