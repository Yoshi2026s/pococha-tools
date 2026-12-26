# 自作ツール置き場を Codex と Claude Code で開発する

共通ルールは [AGENTS.md](../AGENTS.md) にまとめています。[CLAUDE.md](../CLAUDE.md) の先頭にある `@AGENTS.md` から Claude Code も同じルールを読み込みます。チャットの履歴は互いに見えないため、作業の続きは PR とコミットで特定します。

## 初回の準備

Claude Code で [Yoshi2026s/pococha-tools](https://github.com/Yoshi2026s/pococha-tools) を開きます。ローカルにコピーがない場合は、OneDrive の外で次を実行します。すでにコピーがある場合はそのルートで `claude` を起動します。

```sh
git clone https://github.com/Yoshi2026s/pococha-tools.git
cd pococha-tools
claude
```

Claude Code の `/memory` で読み込み対象を確認できます。次の文を貼り付けてください。すでにレビュー対象がある場合は「PR のレビュー」から始められます。

```text
初回の確認だけをお願いします。CLAUDE.md、AGENTS.md、docs/distribution.md を読み、
リモートの所有者とリポジトリ名、現在のブランチ、HEAD、未コミット変更の有無を確認してください。
一覧・管理画面・ゲーム起動の担当ファイルと検証方法、並行作業の注意点を日本語で簡潔に報告してください。
確認できない項目は未確認とし、ファイル変更、ブランチ作成、投稿、マージは行わないでください。
```

## 同時に作業するとき

例として、Codex が一覧、Claude Code がゲーム起動を担当する場合は、共通のクローンのルートで次を実行します。作業名とパスは毎回未使用のものに替えます。

```sh
git status --short --branch
git worktree list
git fetch origin main
git worktree add -b codex/catalog ../pococha-catalog origin/main
git worktree add -b claude/tag-form ../pococha-tag-form origin/main
```

Codex では `../pococha-catalog` を開き、Claude Code は `../pococha-tag-form` で起動します。別々のクラウド環境を使う場合は各環境のクローンで自分のブランチだけを用意します。別の環境から未プッシュの変更は見えません。

- 先に両者の変更予定を照合します。たとえばゲーム起動側の変更にカードの説明変更も含むなら、`tools.json` の編集担当を一人に決めます。
- PR を出す前とマージ直前に `git fetch origin main` を実行し、`git log --oneline HEAD..origin/main` で新着を確認します。新着があれば自分の作業ブランチで、未コミット変更がない状態で `git merge origin/main` を実行します。
- 競合時は両方の変更意図を照合します。掲載状態は管理者の最新の設定を維持します。意図が判別できない場合は対象箇所を示して担当者に確認します。
- `git diff --check origin/main...HEAD` と `git diff --stat origin/main...HEAD` でコミット済みの差分を確認し、再検証した SHA をレビュー担当に伝えます。

## 変更箇所と確認方法

[配信手順のローカル確認](distribution.md#ローカル確認) に従います。

| 対象 | 主なファイル | 確認する操作と期待結果 |
| --- | --- | --- |
| 一覧（自作ツール置き場側） | Yoshi2027s 側の一覧 | スマホ幅と PC 幅で横にはみ出さず、検索・カテゴリで絞り込め、ツール移動で条件が解除されて指定のカードに移動する。該当なしから条件を解除すると一覧に戻る |
| 掲載データ | `tools.json`, `assets/thumbnails/` | ID が一意で、公開・非公開ともに HTTPS の項目が一覧と移動メニューに一致する。非公開カードはタイトルと写真を保持し、リンクがなく「現在非公開」と表示される。画像が読み込め、拡大・前後移動・Escape 後も選択位置を保つ |
| ゲーム起動 | `launch.js`, `run/wars/`, `run/railway/` | 配信応答を模擬して起動し、整合性チェックの失敗時に起動しないこと、置き場へ戻るリンクを確認する |
| 新規ツール | `tools.json`、配信窓口 | [配信登録](registration.md)に従い、本人限定からの切り替えを模擬確認する |
| 管理画面 | 本人専用サイト | 配信状態をモックし、未認証・保存成功・更新競合時の再取得を確認する |

配信管理のテストにはモックを使います。公開リポジトリと Pages に置く資料や PR に、個人情報、実データ、認証情報を含めないでください。

## PR のレビュー

[Windows の自動レビュー](../windows-review/README.md)の対象は、`Yoshi2026s` がこのリポジトリの `codex/` または `claude/` で始まるブランチから `main` に出した、下書きではないオープンな PR です。別のアカウントで作成した PR は、次の手順で相手にレビューを依頼してください。

対象の PR に判定が付かないときは、Windows 側の `activity.log` で PR 番号とコミットを確認してください。旧版などでレビューの異常終了を示す `done=stopped` の記録が残っている間、同じ PR の同じ base SHA と head SHA の組み合わせは再試行されません。

Claude Code の認証を確認するには、監視と同じ Windows ユーザーで `claude auth status --text` を実行します。期限切れの場合は `claude auth login` で契約中の Claude アカウントに入り、状態を再確認してください。API 課金には切り替えません。ログインの成功とレビューの完了は別です。認証情報やコマンドの出力を PR に貼らないでください。

既存の記録は削除せず、判定コメントの担当と対象 SHA を確認してください。`codex/` の PR は Claude Code、`claude/` の PR は Codex が担当します。対象 SHA が PR の最新の head SHA（40桁）と一致し、同じ判定が二重に投稿されていないことを確認してください。

文書だけの PR も原則として実装していない側がレビューします。次の文の〈PR URL〉を置き換え、相手に渡します。

```text
〈PR URL〉のレビューのみをお願いします。AGENTS.md と依頼内容を確認し、
PR の base SHA と head SHA を特定して、共通祖先から head までの差分を調べてください。
実装者の報告と自分で確認した結果を分け、重要な順に不具合・ルール違反・好みを区別し、
ファイルと行番号、影響、再現手順または根拠、修正案を示してください。
最後にレビュー担当名、PR URL、確認した base SHA と head SHA（各40桁）、未確認事項、
判定（マージ可・要修正・判定保留）を日本語で返してください。
ファイル編集、コミット、プッシュ、GitHub への投稿、承認、マージは禁止です。
```

レビュー結果はユーザー経由で実装担当に渡せます。同じ GitHub アカウントを使う場合も、どちらの AI が確認したか分かるようにします。GitHub の承認数とは別に、[共通ルール](../AGENTS.md#検証とマージ) の条件を確認してください。

### 取り込み前後の確認

別の変更で `main` が進んだ場合は、作業ブランチで最新の `main` を取り込んだ後、次を確認します。`OLD_BASE` と `REVIEWED` には「マージ可」を得た時点の PR の base SHA と head SHA をそれぞれ入れます。

```sh
OLD_BASE='レビュー時のbase SHA'
REVIEWED='レビュー済みhead SHA'
git fetch origin main
git merge-base --is-ancestor origin/main HEAD
git log --first-parent --format='%H %P %s' "$REVIEWED"..HEAD
git diff --raw --no-abbrev --no-renames "$OLD_BASE"..."$REVIEWED"
git diff --raw --no-abbrev --no-renames origin/main...HEAD
```

1. 最新の `origin/main` が HEAD の祖先であること（終了コード 0）を確認します。履歴の第1親をレビュー済み SHA までたどり、途中のコミットがすべて `main` の取り込みで、第2親が `main` の履歴上にあることを確認します。競合を解消した場合や手を加えた場合は再レビューです。
2. 2つの `git diff` が成功し、出力が完全に一致するか確認します。パス、ファイルモード、変更前後のオブジェクト ID を比較するため、同じファイルの別の行が変わった場合も再レビューになります。`git range-diff` だけではマージ時の変更を見落とすことがあります。
3. 条件を確認でき、再検証も通ったら、実装担当は元の判定、旧・新 SHA、比較結果と検証結果を引き継ぎに残します。不明点や差異があれば相手に再レビューを依頼します。

### Yoshi の最終判断

2往復で意見がまとまらなければ、両案と影響を示して Yoshi に判断を求めます。レビュー省略、判定の上書き、緊急修正は [レビュー条件の例外](../AGENTS.md#レビュー条件の例外) に従い、PR に「対象 SHA／Yoshi の判断／適用範囲／理由」を記録します。緊急修正だけの指示では、修正後もレビューが必要です。

## 実装を依頼するとき

```text
〈目的〉を実装してください。完了条件は〈操作と期待結果〉です。
担当は〈ファイル〉、他の担当が作業中の範囲は〈ファイルまたはなし〉です。
AGENTS.md を読み、作業場所・差分・進行中の PR を確認して、競合を避けてください。
変更箇所に応じた動作確認を行い、PR を作成したら相互レビューのためマージを保留してください。
docs/collaboration.md の引き継ぎ書式に沿って日本語で結果を返してください。
```

## 引き継ぎ書式

PR 本文または次の担当に渡すメッセージに使います。修正後は新しい SHA と再検証結果を添えます。

```text
目的・完了条件：
実装担当（Codex / Claude Code）：
PR URL・ブランチ・対象 SHA：
変更ファイルと変更理由：
確認した環境・操作・結果：
未確認事項・懸念点：
レビュー担当・確認済みの base SHA と head SHA・判定（未実施なら「未レビュー」）：
例外を適用した場合の根拠・記録先：
次の担当・依頼する作業・マージ保留の有無：
```

[レビュー条件の例外](../AGENTS.md#レビュー条件の例外) に該当しない限り、最新の SHA で「マージ可」を得るまで待ちます。例外を適用しても、検証と Yoshi による明示的な保留解除（保留指定がある場合）が必要です。マージ後は [自作ツール置き場](https://yoshi2027s.github.io/) と各ゲームの起動ページ で反映を確認し、結果を引き継ぎに追記します。
