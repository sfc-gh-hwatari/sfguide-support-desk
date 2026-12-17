# サポートデスク：問い合わせの仕分けと回答案、お客様の声の例

**届いた声を仕分けて、根拠のある返信に。**

家電メーカーのお客様相談室（架空の「そらまど家電」）に届く問い合わせを、Snowflake の中で読む業務アプリの例です。Cortex AI Functions が種類・感情・安全の疑いを付けて個人情報を伏せ、Cortex Search が探したヘルプ記事を根拠に `AI_COMPLETE` が回答案を書き、`AI_AGG` がお客様の声を週ごとに要約します。Live 版は Snowflake App Runtime で動く Next.js アプリで、サンプル版は架空の問い合わせ 2,405 件と記事 70 本をブラウザだけで動かします。

- **パックの説明ページ**: https://sfc-gh-hwatari.github.io/sfguide-support-desk/
- **ブラウザで試す（アカウント不要）**: https://sfc-gh-hwatari.github.io/sfguide-support-desk/try/
- **Live 版の手順**: [Live 版](#live-版)

![受信箱。新規 20 件・対応中 27 件・保留 26 件。安全の疑いがある 5 件が先頭に並ぶ](docs/images/inbox.jpg)

> **合成データ・説明用のロジックです。** 会社・お客様・問い合わせ・ヘルプ記事・型番（`SRMD-` で始まるもの）は、すべてスクリプトで作った架空のものです。実在の企業・人物・製品とは関係ありません。Snowflake の公式製品ではなく、Snowflake サポートの対象外です。
>
> **サンプル版の AI の出力はサンプルです。** 要約・回答案・FAQ の下書き・週の要約・検索結果は、Live 版で一度生成した結果を記録したもので、ブラウザでは生成しません。AI が書いた文には、画面に「【サンプル】」と表示します。

2026年12月に、SE のデモ用アカウント（AWS 東京）で、セットアップからデプロイ・撤去までを確かめました。Live 版の画面・AI・書き込みは、手元の `next dev` をアプリのロールで Snowflake につないで確かめています（「既知の制限」も参照）。

## 画面（7 画面）

| 画面 | 中身 | Live 版で使う Snowflake の機能 |
| --- | --- | --- |
| 受信箱 `/` | 対応待ちの問い合わせを、安全の疑い → 初回応答の期限超過 → 期限が近い・強い不満の順に並べる。状態の件数、種類・製品・感情のチップ、SLA の残り時間、絞り込み | `AI_CLASSIFY`・`AI_SENTIMENT`・`AI_FILTER`・`AI_COMPLETE`（一括で処理した結果） |
| 問い合わせ `/tickets/[id]/` | やりとり（伏せ字）、AI の要約と抽出、お客様の購入とほかの問い合わせ、回答案（根拠の記事番号・送る前に確かめること）、関連ナレッジ。返信・担当・エスカレーション・保留・解決 | `AI_REDACT`、Cortex Search、`AI_COMPLETE`（`claude-sonnet-4-5`）、`TICKET_ACTIONS` への INSERT |
| クレームの芽 `/watch/` | 7 日のうちに 3 回以上問い合わせ、否定的な声が 2 回以上あったお客様 | `AI_SENTIMENT`・`AI_COMPLETE`（気持ちの抽出）、SQL のウィンドウ集計 |
| ナレッジ検索 `/knowledge/`・記事 `/knowledge/[id]/` | ふだんの言葉で記事を探す。記事ごとに、いちばん近かった問い合わせと、答えきれなかった件数 | Cortex Search（`SEARCH_PREVIEW`）、`AI_EMBED`・`AI_FILTER` |
| お客様の声 `/voc/` | 週ごとの件数（種類別）、否定的な声の割合、いま増えている声（急増スコア）、製品 × 週の要約、お客様の言葉の抜粋 | `AI_CLASSIFY`・`AI_SENTIMENT`・`AI_AGG`・`AI_REDACT` |
| ナレッジのすき間 `/gaps/` | 記事で答えきれない話題、例の問い合わせ、FAQ の下書き（「下書きとして保存」）、見直したい記事 | `AI_EMBED`・`AI_FILTER`・`AI_COMPLETE`、`ARTICLE_DRAFTS` への INSERT |
| 運用 `/ops/` | 初回応答・解決までの時間、残件、CSAT、SLA の超過（週・チャネル・種類） | SQL（`V_TICKETS`） |

ログインの画面はありません。利用者は架空のオペレーター「佐々木 美咲」です。ライトとダークを切り替えられ、390 px の幅でも使えます。

## サンプル版を手元で動かす

Node.js 22 以降が必要です。Snowflake アカウントは使いません。

```bash
git clone https://github.com/sfc-gh-hwatari/sfguide-support-desk
cd sfguide-support-desk/support-desk
npm ci
npm run dev:sample   # http://localhost:3412/sfguide-support-desk/try/
```

GitHub Pages 用の静的ビルドを作り直すときは、`support-desk/` で `npm run build:try` を実行します。結果は `docs/try/` と `docs/404.html` に出ます。GitHub Pages と同じ配信（404 の扱いを含む）で確かめるには、リポジトリ直下で `node tools/serve-pages.mjs docs sfguide-support-desk 4412` を実行し、http://localhost:4412/sfguide-support-desk/try/ を開きます。

検査とスクリーンショットは `tools/` にあります（Playwright）。

```bash
cd tools && npm install
node smoke.mjs                 # 8 画面。all screens clean になること
node deeplink.mjs              # 奥の画面の URL を直接開けること
node capture-screenshots.mjs   # docs/images/*.jpg（1440×900）
node facts.mjs                 # 説明ページと README に書いた数字
```

## サンプル版のしくみ

- **画面は Live 版と同じ**: `app/**/page.tsx`（Live）と `app/**/page.sample.tsx`（サンプル）は、同じ `components/*-view.tsx` を表示します。サンプル版のビルドは `pageExtensions: ["sample.tsx", "sample.ts"]` で `*.sample.tsx` だけを使い、API ルートは含めません。詳しい画面（問い合わせ 162 件・記事 70 本）は `generateStaticParams` で 1 枚ずつ HTML にするので、URL を直接開けます。
- **API はブラウザ内で答える**: 画面は `fetch("/api/...")` でデータを取ります。サンプル版では `lib/sample/install.ts` が同じオリジンの `/api/*` を受け取り、`lib/sample/api.ts` が答えます。
- **答えは Live 版の記録**: `scripts/record-snapshot.mjs` が Live 版の dev サーバーに、画面が出せるすべての組み合わせ（受信箱から開ける問い合わせとその回答案 73 件、記事 70 本、検索例 6 つ、8 製品 × 8 週の要約、17 話題の FAQ の下書き）を問い合わせ、`lib/sample/snapshot.json` に書きます。AI の文には、`lib/sample/api.ts` が「【サンプル】」を付けます（Live 版の表には入れません）。
- **書き込みはブラウザのメモリ**: 返信・担当・エスカレーション・保留・解決・下書きの保存は、タブの中だけで反映し、再読み込みで初期状態に戻ります。
- **自由入力**: ナレッジ検索は、記録した 6 つの検索例に答えます。ほかの言葉には「サンプル版では、用意した質問（選択肢）にだけ答えます。」と出します。

## Live 版

### 前提条件

- エディション：特定のエディションに限られた機能は使っていません。Cortex AI Functions・Cortex Search・App Runtime が使える商用リージョンのアカウントが要ります（確かめたのは AWS 東京。トライアルと政府向けリージョンは確かめていません）
- ロール：`sql/00_setup.sql` は USERADMIN・SYSADMIN・ACCOUNTADMIN を使います（AI 関数とモデルの付与に ACCOUNTADMIN が要ります）
- 機能：Cortex AI Functions（`AI_REDACT`・`AI_CLASSIFY`・`AI_SENTIMENT`・`AI_FILTER`・`AI_EMBED`・`AI_COMPLETE`・`AI_AGG`）、Cortex Search、Snowflake App Runtime（Serverless のコンピュート）
- モデル：一括の要約は `claude-haiku-4-5`、話題のまとめ・回答案・FAQ は `claude-sonnet-4-5`、ベクトルは `voyage-multilingual-2`。リージョンにないモデルは[クロスリージョン推論](https://docs.snowflake.com/ja/user-guide/snowflake-cortex/cross-region-inference)を有効にします（`ALTER ACCOUNT SET CORTEX_ENABLED_CROSS_REGION = 'ANY_REGION'`）
- ツール：Snowflake CLI（`snow app` が使える版。3.33 で確かめました）、Node.js 22
- 確かめた版：Next.js 16.5、React 19.3、`@snowflake/sar-sdk` 0.1.0（2026年12月）
- Snowflake App Runtime は一般提供です。この `app.yml` が使う Serverless のコンピュート（`compute_resource: SERVERLESS`）はパブリックプレビューです

### 手順

リポジトリの直下で、上から順に実行します。

```bash
# 1. ロール・DB・ウェアハウス・AI 関数の付与
snow sql -c <接続名> -f sql/00_setup.sql
# 2. 表・ステージ、CSV の読み込み（data/*.csv を PUT します）
snow sql -c <接続名> -f sql/01_tables.sql
snow sql -c <接続名> -f sql/02_load.sql
# 3. 一括の AI 処理（2,405 件。XSMALL で約 8〜15 分）
snow sql -c <接続名> -f sql/03_enrich.sql
# 4. Cortex Search のサービス
snow sql -c <接続名> -f sql/04_search.sql
# 5. ナレッジのすき間（話題のまとめ・見直したい記事）
snow sql -c <接続名> -f sql/05_gaps.sql
# 6. アプリが読むビューと、アプリのロールの権限
snow sql -c <接続名> -f sql/06_app.sql
# 7. デプロイ
cd support-desk
snow app deploy -c <接続名> --role SUPPORT_DESK_APP_ROLE
# 8. 開ける人を決める
snow sql -c <接続名> --role SUPPORT_DESK_APP_ROLE -q "GRANT USAGE ON APPLICATION SERVICE SUPPORT_DESK_DB.APP.SUPPORT_DESK_APP TO ROLE SUPPORT_DESK_VIEWER"
```

手元の `next dev` で Live 版を動かすときは、`support-desk/` で `SNOWFLAKE_CONNECTION_NAME=<接続名> SNOWFLAKE_ROLE=SUPPORT_DESK_APP_ROLE SNOWFLAKE_WAREHOUSE=SUPPORT_DESK_WH npm run dev` を実行します。接続が OAuth（ブラウザでのログイン）で、ロールを変えると新しいログインを求められる場合は、`scripts/sql-bridge.py` の説明のとおり、Snowflake CLI のセッションを使う開発用の中継を使えます（`127.0.0.1` だけで待ち受け、デプロイしたアプリは使いません）。

### 作られるオブジェクト

| 種類 | 名前 | 作るもの |
| --- | --- | --- |
| ロール | `SUPPORT_DESK_APP_ROLE`（アプリを持ち、動かす）、`SUPPORT_DESK_VIEWER`（アプリを開ける） | `sql/00_setup.sql` |
| データベース・スキーマ | `SUPPORT_DESK_DB`（`CORE`・`KB`・`APP`） | `sql/00_setup.sql` |
| ウェアハウス | `SUPPORT_DESK_WH`（XSMALL、60 秒で自動停止） | `sql/00_setup.sql` |
| 表・ステージ | `CORE.TICKETS`・`MESSAGES`・`CUSTOMERS`・`ORDERS`・`PRODUCTS`・`AGENTS`、`KB.ARTICLES`、書き込み用の `CORE.TICKET_ACTIONS`・`CORE.VOC_SUMMARIES`・`KB.ARTICLE_DRAFTS`、`CORE.SEED` | `sql/01_tables.sql`・`02_load.sql` |
| AI の結果 | `CORE.MESSAGES_MASKED`・`TICKET_INSIGHTS`・`TICKET_TOP_ARTICLES` ほか、`KB.GAP_TOPICS`・`ARTICLE_REVIEW` ほか | `sql/03_enrich.sql`・`05_gaps.sql` |
| Cortex Search | `KB.KB_SEARCH`（`voyage-multilingual-2`、TARGET_LAG 1 日） | `sql/04_search.sql` |
| ビュー | `CORE.V_AS_OF`・`V_TICKETS`・`V_THREAD` | `sql/06_app.sql` |
| App Runtime のアプリ | `SUPPORT_DESK_DB.APP.SUPPORT_DESK_APP` と、そのコードのステージ・成果物のリポジトリ | `snow app deploy` |

### 最小権限

アプリは所有者の権限で動き、すべての問い合わせが `SUPPORT_DESK_APP_ROLE` で流れます。このロールに付けるのは次だけです（`sql/00_setup.sql`・`04_search.sql`・`06_app.sql`）。

- ウェアハウス `SUPPORT_DESK_WH` の USAGE、DB とスキーマ `CORE`・`KB` の USAGE
- `APP` スキーマの USAGE・CREATE APPLICATION SERVICE・CREATE ARTIFACT REPOSITORY・CREATE STAGE（`snow app deploy` がアプリ・成果物のリポジトリ・コードのステージを作るため）
- 読む表とビューの SELECT。伏せ字前の `CORE.MESSAGES` は付与しません
- 書き込み用の 3 つの表の INSERT（`VOC_SUMMARIES` は MERGE のため UPDATE も）
- Cortex Search のサービスの USAGE
- その場で使う 2 つの AI 関数だけ：`USE AI FUNCTION AI_COMPLETE`・`USE AI FUNCTION AI_AGG`、`SNOWFLAKE.AI_FUNCTIONS_USER`、モデルのロール `CORTEX-MODEL-ROLE-CLAUDE-SONNET-4-5`

一括の AI 処理（`03_enrich.sql`・`05_gaps.sql`）は SYSADMIN で一度だけ流します。アプリの SQL は `support-desk/lib/sql.ts` に定数で置き、利用者の入力はすべてバインド変数で渡します。Live 版でもお客様にメールは送りません。

### 費用と所要時間の目安

- 所要時間：SQL の実行で 15〜25 分（うち一括の AI 処理が 8〜15 分）、デプロイで数分（確かめたときは約 3 分）
- 課金されるもの：
  - 一括の AI 処理のトークン（2,405 件の分類・感情・安全の判定・要約、伏せ字、記事との照合、話題のまとめ）と `SUPPORT_DESK_WH` の実行時間
  - その場の AI のトークン（回答案・FAQ の下書きは 1 回に数千トークン。週の要約は 1 週 1 製品に 1 回で、結果は表に残します）
  - Cortex Search のサービス（置いている間のサービングと、1 日 1 回の更新）
  - App Runtime のアプリが動いているあいだのコンピュートと、コードのステージのストレージ
- **Cortex Search のサービスとアプリは、撤去するまで課金が続きます。** 使い終わったら次の「撤去」を実行してください

### 撤去

```bash
snow sql -c <接続名> -f sql/cleanup.sql
```

アプリ・`SUPPORT_DESK_DB`（表・ビュー・Cortex Search のサービス・ステージ）・ウェアハウス・2 つのロールを消し、最後に `SHOW` で何も残っていないことを表示します。

## 既知の制限

- App Runtime へのデプロイは `SUPPORT_DESK_APP_ROLE` で通り、アプリは RUNNING になり、起動のログ（`snow app events`）も確かめました。デプロイした URL をブラウザで開いたときの画面は、ログインが要るため確かめていません（同じコードを、手元の `next dev` でアプリのロールのまま確かめています）
- データの基準の時刻は `CORE.V_AS_OF`（2026年12月10日（木）10:00）に固定しています。実データでは現在時刻に置き換えます
- `AI_SENTIMENT` は、日本語の本文では観点別（品質・対応・配送など）が判定されなかったため、全体の感情だけを使っています
- 一括の AI の結果は、セットアップのときに一度だけ作ります。新しい問い合わせを足すときは、`03_enrich.sql` の処理を差分で流す仕組み（タスクなど）を足してください
- 回答案の根拠は、検索の上位の記事と、その本文が参照する記事だけに絞っています。記事のない話題（Wi-Fi が切れるなど）では、根拠なしの下書きになり、画面に「記事なし」と出ます
- サンプル版のナレッジ検索は、記録した 6 つの検索例だけに答えます。回答案は、受信箱に並ぶ 73 件だけを記録しています（解決済みの問い合わせは Live 版でも回答案を作りません）
- サンプル版で保存した返信や下書きの時刻は、ブラウザの今の時刻です
- 手元の `next dev` を OAuth の接続でアプリのロールに切り替えると、Node のドライバーがブラウザでのログインを求めることがあります。そのときは `scripts/sql-bridge.py` を使います

## CoCo で自分のデータに合わせる

このリポジトリを CoCo で開き、たとえば次のように頼みます。

- 「自社の問い合わせ管理システムのチケットとコメントを、`CORE.TICKETS` と `CORE.MESSAGES` の形に合わせるビューを作って。`sql/03_enrich.sql` をそのビューから流せるようにして」
- 「`AI_CLASSIFY` の種類のラベルと説明を、自社の問い合わせ分類に書き直して、20 件で結果を見せて。受信箱のチップの色（`components/chips.tsx`）も合わせて」
- 「初回応答の期限（`V_TICKETS` の `SLA_HOURS`）と受信箱の並び順（`lib/desk.ts` の `ticketRow()`）を、自社のチャネルと優先度に合わせて直して。サンプル版（`lib/sample/api.ts`）も同じにして」

作り直すときの手順と、指標の定義は [BUILD-GUIDE.md](BUILD-GUIDE.md) にあります。

## ディレクトリ構成

```
sfguide-support-desk/
├── README.md         # このファイル
├── BUILD-GUIDE.md    # しくみ・指標・CoCo での作り直し方
├── LICENSE           # Apache License 2.0
├── sql/              # Live 版のセットアップ（00〜06 を順に）と撤去（cleanup.sql）
├── data/             # 合成データの生成スクリプト（固定シード）と CSV、README.md
├── docs/             # GitHub Pages（説明ページ、スクリーンショット、DESIGN.md、try/ = サンプル版、404.html）
├── tools/            # 検査・スクリーンショット・数字の確認（Playwright）
└── support-desk/     # アプリ（Next.js、Snowflake App Runtime）
    ├── app/          #   画面（page.tsx / page.sample.tsx）と API ルート（app/api/**/route.ts）
    ├── components/   #   画面の部品（*-view.tsx）と UI 部品
    ├── lib/          #   SQL（sql.ts）・データの取り出し（desk.ts）・SDK（snowflake.ts）。lib/sample/ はサンプル版
    ├── scripts/      #   build-try.mjs・write-404.mjs・record-snapshot.mjs・sql-bridge.py
    └── app.yml       #   App Runtime の設定
```

## ライセンス

[Apache License 2.0](LICENSE)。これは説明用の例で、現状のまま提供します。Snowflake の公式製品ではなく、Snowflake サポートの対象外です。

作成：Hiroki Watari（Snowflake）· 最終確認：2026年12月
