import { parseProblem } from './parse';
import type { Problem } from './problem';

/** content/problems の全ファイルを検査し、正しいものだけを難しさの順に返す */
export function loadProblems(
  files: Record<string, unknown>,
  report: (message: string) => void = console.error,
): Problem[] {
  const problems: Problem[] = [];
  for (const [path, data] of Object.entries(files)) {
    const result = parseProblem(data);
    const name = path.split('/').pop()!.replace(/\.json$/, '');
    if (!result.ok) report(`問題「${name}」を読み込めません\n${result.errors.join('\n')}`);
    else if (result.problem.id !== name) report(`問題「${name}」のidがファイル名と違います: ${result.problem.id}`);
    else problems.push(result.problem);
  }
  return problems.sort((a, b) => a.level - b.level || a.id.localeCompare(b.id, 'en', { numeric: true }));
}
