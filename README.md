# 図形問題

中学受験の図形問題の解き方を、一手ずつ図を動かして見せる、小学6年生向けのアプリです。面積と比、角度、図形の移動、立体図形の4分野、計38問を収録しています。

## 使い方

`npm run build` で `dist` フォルダーに2つのファイルができます。

| 端末 | 使い方 |
|---|---|
| PC、Android | `dist/index.html` をブラウザーで開く。このファイル1つだけで、通信なしで動く |
| iPad | `dist` の2ファイル(`index.html` と `sw.js`)を、httpsで開けるWebの同じ場所に置き、Safariで開く。共有メニューの「ホーム画面に追加」をしておくと、次からは通信なしで開ける |

iPadでは、HTMLファイルを「ファイル」アプリから直接開いても、JavaScriptが動かないとされています。

### GitHub Pagesでの公開

`main` ブランチにpushすると、[pages.yml](.github/workflows/pages.yml) がテストとビルドを行い、通った時だけ公開します。最初に一度、リポジトリのSettings → Pages → Sourceで「GitHub Actions」を選んでおきます。

学習の印とふりがなの設定は、端末のブラウザーの中だけに保存します。外部には何も送信しません。

## 開発

Node.js 22.12以上が必要です。

```
npm install
npm run dev     # 開発用サーバー
npm test        # 計算、問題データの検査
npm run e2e     # ビルドして、画面を実際のブラウザーで検査
```

`npm run e2e` は、Microsoft Edgeと、`npx playwright install webkit` で入れるWebKitを使います。

テストは `npx vitest` ではなく `npm test` で実行してください。Windowsで作業フォルダーが小文字の `c:\` として渡されると、`npx vitest` は失敗します。

## 問題を追加する

1. `content/problems/` にある近い形の問題を写し、新しい名前のJSONにする。`id` はファイル名と同じにする。
2. 点、図の部品、ステップ、答えを書きかえる。書き方は [specs/design.md](specs/design.md) の4章と5章にある。
3. ヒント、ステップ、ポイントの文は、にゃんタコのセリフにする。どの文も「〜だにゃ。」「〜するにゃ。」「〜かにゃ?」のように終える。問題文はふつうの文にする。
4. `answer.checks` に、答えを図の座標から計算し直す式を書く。
5. `npm test` を実行する。答えと図の食い違い、計算式の誤り、長すぎる文、枠からのはみ出しが見つかる。
6. `npm run e2e` を実行し、`test-results/shots/` の画像で見た目を確かめる。

ふりがなを付ける語は `content/glossary.json` に足します。全問題に自動で付きます。

## バージョンを上げる

公開する変更ごとに、`content/changelog.json` の先頭に1件足します。先頭の番号が、今のバージョンとしてホーム画面に出ます。

- 問題の追加、バグ修正、細かい修正: マイナーを上げる(2.1 → 2.2)
- 機能追加などの大きな変更: メジャーを上げる(2.2 → 3.0)

アプリに組み込むパッケージを増やした時は、`src/licenses.ts` にもライセンスを足します。忘れると `npm run build` が失敗します。

## 仕様

[要件](specs/requirements.md)、[収録問題](specs/problems.md)、[設計](specs/design.md)、[タスク](specs/tasks.md)
