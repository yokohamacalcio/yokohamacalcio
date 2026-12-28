# AGENTS.md — このリポジトリで作業する AI・開発者向けの説明書

横浜の社会人サッカークラブ **Yokohama Calcio** の公式サイト（https://yokohamacalcio.com ）です。
Claude・Codex など、どの AI でもこのファイルだけで作業を始められるように書いています。
「なぜそう決めたか」は [`docs/adr/`](docs/adr/README.md) にあります。過去の判断を変えるときは、新しい ADR を追加してください。

## 1. 仕組み

```
管理者（オーナー）
 ├─ GitHub 上でファイルを直接編集
 └─ 管理画面 admin.html で試合・選手などを保存 → GitHub API で JSON を main に直接コミット
                     │
GitHub（このリポジトリ） main ブランチ ＝ 公開中のサイトそのもの
 ├─ GitHub Actions
 │   ├─ generate-seo.yml : データが変わると scripts/generate_seo.py を実行し、
 │   │                     calendar.ics・sitemap.xml・HTML 内のマーカー部分を作り直してボットがコミット
 │   └─ translate.yml    : news.json の訳が欠けた言語を自動翻訳してコミット
 └─ GitHub Pages : main をそのまま https://yokohamacalcio.com として配信（CNAME）
                     │
閲覧者のブラウザ : HTML を表示し、JavaScript が HubApp 公開API（失敗時は履歴JSON）を読んで試合・選手・スタッツを描く
```

- **main にマージ ＝ 1〜2分で本番に反映**。開発環境（プレビュー）はない（[ADR 0005](docs/adr/0005-no-staging.md)）。
- サーバー側のプログラムはない。選手・スタッツ・試合・イベントの正本は HubApp（`hub.yokohamacalcio.com`）の公開APIで、契約は [`docs/public-api-contract.md`](docs/public-api-contract.md)。問い合わせフォームの送信先は Google Apps Script → スプレッドシート。
- リポジトリは非公開だが、**Pages が配信するファイル（JSON を含む）は誰でも見られる**。配信しないファイルは `_config.yml` の `exclude` に書く。

## 2. 主なファイル

| パス | 役割 |
|---|---|
| `*.html` | 各ページ。ページ固有の JavaScript と翻訳辞書（`YC.register({ja, it, en, …})`）がページ内にある |
| `js/common.js` | ヘッダー・フッター・メニュー・言語切り替え（`LANGS`）・共通の翻訳・選手募集オン/オフ（Hub `/api/public/recruitment`、初期値とfallbackは募集あり。`false` のときだけ join/prova のCTA・メニュー・フッター項目を隠し、join/問い合わせ/FAQに案内、問い合わせフォームの体験選択肢を無効化、title/description/OGからメンバー募集を外す。静的HTMLは募集ありのまま） |
| `js/data.js` | HubApp 公開API（roster/stats/matches/events）の読み込み・正規化・履歴JSON fallback、日付・選手・対戦相手などの共通処理 |
| `js/admin-*.js` / `admin.html` | 管理画面。`admin-stats.js` がスタッツ計算の正本（ブラウザでも Node でも動く） |
| `scripts/generate_seo.py` | 静的な試合一覧・JSON-LD・sitemap.xml・calendar.ics の生成（`PUBLISH_PERSON_NAMES` で選手名を出すか切り替え） |
| `players.json` `matches.json` `stats.json` ほか | 履歴fallback/SEOキャッシュと編集用データ。正本は HubApp 公開API。`stats.json` の再計算は fallback/SEO 用だけ |
| `tools/checks/` | 確認用スクリプト（§5） |
| `docs/` | ADR・用語集 |

使われていないファイル：`build-stats.js`・`js/training.js`（削除の可否はオーナーに確認中。Issue #2）。

## 3. データの注意点

- 試合データの選手は**名前の文字列**で記録されている（例：`"山田 太郎 x2 (23')"`、GK は `"山田 太郎(2)"` で括弧内が失点）。照合は `js/admin-stats.js` の `parseList` / `makeIndex().resolve` が正本。
- 同じ処理が `stats.html`・`js/data.js`・`js/admin-matches.js`・`scripts/generate_seo.py` にも別々にある。**どれか1つを直したら、ほかも同じように直す**（一本化は Issue #8 で相談中）。
- 三つ巴の試合は `sub_matches` に対戦ごとの得点者・アシスト・`goalkeeper` を持つ。
- `stats.json` と `players.json` の `caps` は履歴fallback/SEOキャッシュとして、`admin-stats.js` の計算結果と一致していなければならない（`node tools/checks/check-stats.js`）。公開ページの正本は HubApp APIで、APIが有効なとき fallback にだけある選手・試合は復活させない。
- 2027年の大会IDは `kanagawa_league`（神奈川県リーグ3部）・`yokohama_league`（横浜市リーグ3部）・`yokohama_cup`（横浜市民大会）。2リーグの順位表は分離し、公式データがない間は空で「未公開」と表示する。サンプルチーム・結果・ブロックを作らない。
- 管理画面の選手・練習（イベント）は読み取り専用。`players.json` / `trainings.json` / `stats.json` の生JSON保存と import は禁止し、修正は HubApp で行う。試合編集は編集用詳細と fallback/SEO キャッシュだけを更新する。
- `index.html` `matches.html` の `<!-- 名前_START -->〜<!-- 名前_END -->` の間は自動生成。手で編集しない。

## 4. 作業のルール

- **1つの PR には1つの課題**。ブランチは `claude/…` などの作業用ブランチから。**main に直接 push しない**。
- PR 前に `git fetch origin main` で main の最新を確認する。オーナーは頻繁に main を直接編集・保存している。
- **PR の説明文は日本語**で、オーナー（イタリア語話者・非エンジニア）向けに「何が変わるか／マージ後にやること／戻し方（Revert）」を書く。**イタリア語訳は `<details>` で折りたたむ**。技術的な詳細は最後にまとめる。
- PR・Issue・オーナーへの連絡（LINE の文面など）には、**「なぜこの変更をするのか（今何が困っているか）」と「この変更で誰が嬉しいのか」**を必ず書く（[ADR 0007](docs/adr/0007-explain-why-and-who.md)）。PR の説明文は「なぜ変えるのか → 誰が嬉しいのか → 何が変わるか → マージ後にやること → 戻し方 →（折りたたみの）イタリア語 → 技術的な詳細」の順。
- PR・Issue の**担当者は `yokohamacalcio`**（オーナー）。マージするのはオーナー。
- 見た目に関わる PR には**変更前・変更後のスクリーンショット**を付ける。画像は **`pr-assets` ブランチ**（main にマージしない）に置き、`https://github.com/yokohamacalcio/yokohamacalcio/blob/pr-assets/<フォルダ>/<画像>.png?raw=true` で参照する（[ADR 0004](docs/adr/0004-pr-screenshots-branch.md)）。
- マージの順番に依存がある PR は、説明文の先頭に ⚠️ で書く。別の PR のブランチを base にした PR は、マージ先が main にならないので避ける。
- 方針の判断（費用の書き方、選手名の扱い、デザインなど）はオーナーが決める。迷ったら Issue で相談する。
- **見た目を変える変更は、必ず事前にオーナー（Luca）へ分かりやすく確認してから**。セクション・SEOリンク段落・フッター項目・フィルターなど、合意していない見た目の追加をしない。フッターは元の項目・色・配置のまま維持する。データ/機能の修正で見た目を変えない。
- コード内のコメントはイタリア語（既存の慣習）。

## 5. 確認の手順（PR を出す前に）

```bash
node tools/checks/check-public-api.js # HubApp API の正規化・fallback・プライバシー除去
node tools/checks/check-stats.js     # stats.json・caps が管理画面の計算と一致するか
node tools/checks/check-i18n.js      # 翻訳の欠け・言語間の数字の食い違い・HTML と辞書の食い違い
# ブラウザでの確認（初回だけ: npm install --no-save playwright && npx playwright install chromium）
node tools/checks/check-pages.js     # 全ページ×全言語で JS エラー・日本語の残り・#training の動作
```

- データを変える PR では、**変更前と変更後で `admin-stats.js` の計算結果が一致すること**を確認する（背番号ごとに比較）。
- 見た目を変える PR では、変更前（main）と変更後のページを同じ画面サイズ（パソコン 1280px・スマホ iPhone 相当）で撮って比べる。
- 実名が出ていないかを確認するときは、**フルネーム**（`players.json` の漢字・カナ・ローマ字の氏名）で探す。名前の一部（読みの2文字など）だけだと、ふつうの言葉と区別できない（例：「エラ」と「エラー」）。
- 外部のフォントやアイコン、HubApp はローカルでは読めないことがある。比較は同じ条件で行い、PR にその旨を書く。

## 6. 守ること

- **選手の個人情報**：実名・生年月日・出身地が `players.json` などにあり、サイトで公開されている。テスト・ログ・PR の外（外部サービス）に実名を持ち出さない。名前を検索に出すかの方針は [ADR 0002](docs/adr/0002-player-names-search.md)。
- 秘密情報（トークン・パスワード）をリポジトリに入れない。管理画面はオーナーの GitHub トークンを sessionStorage に保存する作り。
- 管理画面は**本番の main に直接保存**する。テストで管理画面を動かすときは GitHub API を偽物に差し替える（実データを書き換えない）。
- `.github/workflows/` の変更はリポジトリへの書き込み権限で動く。外部パッケージは必要最小限にする。

## 7. 多言語

- 対応言語は `js/common.js` の `LANGS`。各ページの `YC.register` に全言語の文章を持つ（その場で翻訳はしない）。
- 訳語は [`docs/i18n/glossary.md`](docs/i18n/glossary.md) の用語集に合わせる。イタリア語はオーナー（ネイティブ）の表現を基準にする。
- データの多言語の欄（対戦相手名・会場名・ニュースなど）に訳がない言語は、英語 → 日本語の順で代わりに表示する。
- ニュース（`news.json`）は保存時に `scripts/translate_news.py` が自動翻訳する。

## 8. 進行中・保留中のもの

- Issue #2：`build-stats.js` を使っているか、ファビコンの更新、対戦相手ロゴ画像（オーナー回答待ち）
- Issue #8：公開方式の変更（生成物をコミットしない）と計算の一本化（オーナーと相談中）
- PR #5：選手名を検索エンジン・AI に拾わせない（一度保留 → 12/16 に作り直して再提案中。結果は ADR 0002 に反映する）
- 後回し：選手名のイニシャル化、生年月日の扱い、入団・体験のご案内ページ、SEO/AEO 対策、多言語（es/fr/pt）の追加
