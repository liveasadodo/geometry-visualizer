import { changelog } from '../content';
import { licenses } from '../licenses';

export function Changelog() {
  return (
    <main className="changelog">
      <table>
        <thead>
          <tr><th scope="col">バージョン<wbr />番号</th><th scope="col">変更日</th><th scope="col">変更内容</th></tr>
        </thead>
        <tbody>
          {changelog.map((r) => (
            <tr key={r.version}>
              <th scope="row">v{r.version}</th>
              <td><time dateTime={r.date}>{r.date.replaceAll('-', '/')}</time></td>
              <td><ul>{r.changes.map((c) => <li key={c}>{c}</li>)}</ul></td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="credits">
        <h2>クレジット</h2>
        <p>このアプリは、次のオープンソースソフトウェアを利用しています。名前を押すと、ライセンスの全文を表示します。</p>
        {licenses.map((l) => (
          <details key={l.name}>
            <summary>{l.name} {l.version}</summary>
            <pre lang="en">{l.text.trim()}</pre>
          </details>
        ))}
        <p className="made-with" lang="en">Made with Claude Code</p>
      </section>
    </main>
  );
}
