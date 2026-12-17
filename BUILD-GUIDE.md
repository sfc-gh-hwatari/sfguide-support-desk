# BUILD-GUIDE：サポートデスクのしくみと作り直し方

このガイドは、サポートデスクが何を計算し、Snowflake のどの機能をどこで使っているかを説明します。自社のデータで作り直すときの手順と、CoCo への頼み方もまとめました。10 分ほどで読めます。

## 1. 成果と使う人

家電メーカーのお客様相談室（架空の「そらまど家電」）に、メール・Web フォーム・チャットで毎日 100 件前後の問い合わせが届く想定です。

| 使う人 | 困りごと | サポートデスクでできること |
| --- | --- | --- |
| 一次対応のオペレーター | 1 件ずつ読んで種類を判断し、マニュアルを探して返信を書く | AI の要約と抽出を見て、関連ナレッジを根拠にした回答案から返信を始める |
| スーパーバイザー | 安全にかかわる問い合わせや、怒っているお客様の見落とし | 受信箱が安全の疑い → 期限超過 → 期限が近い・強い不満の順に並ぶ。クレームの芽で繰り返しの問い合わせを見る |
| 品質保証・商品企画 | 新しいファームウェアのあとの不具合の声に、週次の集計まで気づかない | お客様の声で「いま増えている声」と、製品ごとの週の要約を見る。ナレッジのすき間で、答えきれない話題と古い記事を見る |

## 2. アーキテクチャ

```mermaid
flowchart LR
  subgraph Snowflake["Snowflake（SUPPORT_DESK_DB）"]
    RAW["CORE: TICKETS / MESSAGES / CUSTOMERS / ORDERS\nKB: ARTICLES"]
    ENR["03_enrich.sql（一度だけ）\nAI_REDACT → MESSAGES_MASKED\nAI_CLASSIFY・AI_SENTIMENT・AI_FILTER・AI_COMPLETE → TICKET_INSIGHTS\nAI_EMBED + AI_FILTER → 記事で答えられるか"]
    GAP["05_gaps.sql（一度だけ）\nAI_COMPLETE で話題にまとめる → GAP_TOPICS\n古い記事の判定 → ARTICLE_REVIEW"]
    CS["Cortex Search\nKB.KB_SEARCH（voyage-multilingual-2）"]
    V["06_app.sql: V_TICKETS / V_THREAD"]
    ACT["TICKET_ACTIONS / ARTICLE_DRAFTS / VOC_SUMMARIES"]
    RAW --> ENR --> V
    ENR --> GAP
    RAW --> CS
  end
  subgraph App["App Runtime（SUPPORT_DESK_APP、Next.js）"]
    API["app/api/**/route.ts\nlib/desk.ts + lib/sql.ts（バインド変数）"]
    UI["7 画面（受信箱・問い合わせ・クレームの芽・ナレッジ検索・お客様の声・ナレッジのすき間・運用）"]
  end
  V --> API
  CS -- "SEARCH_PREVIEW" --> API
  API -- "AI_COMPLETE（回答案・FAQ 案）\nAI_AGG（週の要約）" --> API
  API -- "INSERT / MERGE" --> ACT
  API --> UI
```

| Snowflake の機能 | どこで | 何をするか |
| --- | --- | --- |
| `AI_REDACT` | `sql/03_enrich.sql` | お客様の本文の氏名・メール・電話番号・住所を伏せ字にする。アプリのロールは伏せ字の `MESSAGES_MASKED` だけを読む |
| `AI_CLASSIFY` | `sql/03_enrich.sql` | 8 つの種類（使い方・不具合・故障・修理・保証・配送・返品・定期便・契約・安全・ご意見・ご要望・お礼）に、説明つきのラベルで分ける |
| `AI_SENTIMENT` | `sql/03_enrich.sql` | 全体の感情（positive / negative / neutral / mixed）。日本語の本文では観点別（品質・対応・配送など）が判定されなかったので、全体だけを使う |
| `AI_FILTER` | `sql/03_enrich.sql` | 安全にかかわる可能性（発煙・焦げたにおい・蒸気の噴き出しなど）と、上位の記事で答えられるか |
| `AI_COMPLETE`（構造化出力） | `sql/03_enrich.sql`・`sql/05_gaps.sql` | 1 行の要約と、型番・症状・いつから・求めること・気持ちの抽出（`claude-haiku-4-5`）。答えきれない問い合わせを話題にまとめ、古い記事を判定する（`claude-sonnet-4-5`） |
| `AI_EMBED` | `sql/03_enrich.sql` | 問い合わせと記事を `voyage-multilingual-2` でベクトルにし、いちばん近い記事を求める |
| Cortex Search | `sql/04_search.sql`・`lib/desk.ts` | 記事 70 本の検索サービス `KB.KB_SEARCH`。アプリは `SNOWFLAKE.CORTEX.SEARCH_PREVIEW` で、製品で絞って問い合わせる（JSON はサーバーで組み、利用者の言葉はバインド変数） |
| `AI_COMPLETE`（リクエスト時） | `lib/desk.ts` | 回答案（本文・根拠の記事番号・送る前に確かめること・方針）と FAQ の下書き。`claude-sonnet-4-5` |
| `AI_AGG` | `lib/sql.ts` | 製品 × 週の問い合わせ全体を 1 つの要約にする。結果は `CORE.VOC_SUMMARIES` に残す |
| Snowflake App Runtime | `support-desk/app.yml` | Next.js をサーバーレスで動かす。所有者の権限（`SUPPORT_DESK_APP_ROLE`）で問い合わせる |

### ガバナンス

- アプリのロール `SUPPORT_DESK_APP_ROLE` は、伏せ字前の `CORE.MESSAGES` を読めません（`sql/06_app.sql` で付与していない）。
- 書き込みは `TICKET_ACTIONS`・`ARTICLE_DRAFTS`・`VOC_SUMMARIES` の 3 つの表への `INSERT` / `MERGE` だけです。値はすべてバインド変数で渡します。
- リクエスト時に使う AI 関数は `AI_COMPLETE` と `AI_AGG` だけに絞り、`GRANT USE AI FUNCTION` で個別に許可しています。モデルは `CORTEX-MODEL-ROLE-CLAUDE-SONNET-4-5` だけです。
- 一括の処理（`03_enrich.sql`・`05_gaps.sql`）は、セットアップのロール（SYSADMIN）で一度だけ流します。
- Live 版でもお客様にメールは送りません。「送信」は返信の本文を `TICKET_ACTIONS` に記録するだけです。

## 3. 指標

| 指標 | 定義 | 計算式（コードのとおり） | 元 | 画面 | 合成データでは |
| --- | --- | --- | --- | --- | --- |
| 優先度 | 受信箱の並び順 | 1：`SAFETY_RISK` かつ未解決 ／ 2：初回応答の期限超過 ／ 3：期限まで 240 分以内、気持ちが「怒り」、または 7 日で 3 回以上かつ否定的 ／ 4：そのほか（`ticketRow()`、`lib/desk.ts`） | `V_TICKETS` | 受信箱・問い合わせ | 安全の疑いの 5 件が先頭に並ぶ |
| 初回応答の期限（SLA） | 受付から最初の返信までの期限 | 安全の疑い 4 時間、チャット 1 時間、ほか 24 時間。`DATEADD(hour, …, CREATED_AT)`（`V_TICKETS`） | `TICKETS`・`TICKET_INSIGHTS` | 受信箱・運用 | 12 月の急増で期限超過が増える |
| 7 日で n 回目 | 同じお客様の直近 7 日の問い合わせ数 | `COUNT(*)`（`CREATED_AT > AS_OF − 7 日`） | `TICKETS` | 受信箱・問い合わせ | 繰り返しのお客様 7 人を仕込んである |
| いま増えている声 | 製品 × 種類の急増 | (直近 7 日の件数 − 前の 8 週の平均) ÷ max(標準偏差, 1)。直近 7 日が 3 件以上のものの上位 6 つ（`getVoc()`） | `V_TICKETS` | お客様の声 | ファームウェア 3.2 のあとの SRMD-CL7 の不具合・故障が最上位 |
| 答えきれない問い合わせ | 今の記事で答えられないもの | 上位 4 記事（`AI_EMBED` の近さ）を見て `AI_FILTER` が「いいえ」。直近 90 日、お礼・ご意見を除く（`gapStats`） | `TICKET_INSIGHTS.KB_COVERED` | ナレッジのすき間・記事 | Wi-Fi が切れる話題に記事がない |
| 話題の提案 | 新しい記事か、記事の更新か | 話題の問い合わせのいちばん近い記事の近さの平均が 0.7 以上なら「記事の更新」（`GAP_UPDATE_SIMILARITY`） | `GAP_TOPICS` | ナレッジのすき間 | 定期便の解約は KB-056 の更新を提案 |
| 見直したい記事 | 問い合わせと食い違う記事 | 直近 60 日に 10 件以上でいちばん近かった記事について、`AI_COMPLETE` が outdated と判定 | `ARTICLE_REVIEW` | ナレッジのすき間 | ファームウェアの記事（KB-008）や、10 月のサイト改修のあとの定期便の記事（KB-056）など 7 本 |
| クレームの芽 | 繰り返し、否定的なお客様 | 直近 30 日に、どこかの 7 日間で 3 回以上の問い合わせ、そのうち否定的・入りまじる・怒り・不満が 2 回以上（`watch`・`getWatch()`） | `V_TICKETS` | クレームの芽 | 仕込んだ 7 人を含む 9 人が出る |
| 初回応答時間の中央値 | 直近 30 日 | `MEDIAN(DATEDIFF(minute, CREATED_AT, FIRST_RESPONSE_AT)) / 60` | `V_TICKETS` | 運用 | 4.3 時間。12 月はメールの応答が遅くなる |
| 期限超過率 | 直近 30 日 | `COUNT_IF(COALESCE(FIRST_RESPONSE_AT, AS_OF) > SLA_DUE_AT) / COUNT(*)` | `V_TICKETS` | 運用 | 12.9% |
| CSAT | 直近 30 日の満足度（1〜5） | `AVG(CSAT)`（回答のあるものだけ） | `TICKETS` | 運用 | 全体 3.42。定期便・契約がいちばん低い（2.95） |

基準の時刻は `CORE.V_AS_OF`（2026年12月10日（木）10:00）です。実データでは `CONVERT_TIMEZONE('Asia/Tokyo', CURRENT_TIMESTAMP())::TIMESTAMP_NTZ` に置き換えます。

## 4. CoCo で作り直す

段階ごとに、頼み方と確かめ方を書きます。

1. **データを置く**
   - 「問い合わせ・メッセージ・お客様・購入・ヘルプ記事の 5 つの表を、`sql/01_tables.sql` の形で作って、`data/*.csv` を読み込んで」
   - 確かめ方：`SELECT COUNT(*)` が `data/README.md` の行数と一致する。
2. **一括の AI 処理**
   - 「`sql/03_enrich.sql` を、まず 20 件に `LIMIT` して流し、種類・感情・安全の疑い・要約の結果を見せて」
   - 確かめ方：安全の疑いが、発煙・焦げたにおいの問い合わせだけに付く。カビのにおい・動かないだけの問い合わせに付かない。
3. **検索**
   - 「記事に Cortex Search のサービスを作って、`定期便を解約したい` で上位 3 件を出して」
   - 確かめ方：KB-056「定期便を解約する」が 1 位に出る。
4. **アプリ**
   - 「受信箱・問い合わせ・お客様の声の 3 画面と API ルートを作って。SQL は `lib/sql.ts` に定数で置き、値はすべてバインド変数にして」
   - 確かめ方：`tools/smoke.mjs` を Live の dev サーバーに向けて流し、`all screens clean` になる。
5. **デプロイ**
   - 「`app.yml` を作って、`SUPPORT_DESK_APP_ROLE` で App Runtime にデプロイして」
   - 確かめ方：`SHOW APPLICATION SERVICES IN SCHEMA SUPPORT_DESK_DB.APP` が動いている状態を返す。

## 5. 自社のデータとの対応表

| このパックの表・列 | 自社のデータで当てはまるもの |
| --- | --- |
| `CORE.TICKETS`（チャネル・件名・受付日時・状態・担当・初回応答・解決・CSAT） | 問い合わせ管理（チケット）システムのチケット |
| `CORE.MESSAGES`（送り手・日時・本文） | チケットのコメント・メールの本文・チャットのログ |
| `CORE.CUSTOMERS`・`CORE.ORDERS` | 会員・製品登録・購入履歴・定期便の契約 |
| `KB.ARTICLES`（種類・製品・本文・更新日） | FAQ・ヘルプセンターの記事・マニュアルの抜粋 |
| `CORE.AGENTS` | オペレーターと担当チーム |
| 種類のラベル（`AI_CLASSIFY`） | 自社の問い合わせ分類（説明文を自社の言葉に） |
| 初回応答の期限 | 自社の SLA（チャネル・優先度ごと） |

## 6. 検証

2026年12月に、SE のデモ用アカウント（AWS 東京、クロスリージョン推論あり）で次を確かめました。

- `sql/00_setup.sql` から `06_app.sql` までを順に流した（一括の AI 処理は 2,405 件で約 8 分）。
- Live の dev サーバーを `SUPPORT_DESK_APP_ROLE`（二次ロールなし）で動かし、全画面と 15 本の API、回答案・週の要約・FAQ の下書き・返信・担当・エスカレーション・保留・解決・下書きの保存を一度ずつ実行した。
- `scripts/record-snapshot.mjs` で Live の応答を記録し、サンプル版（`docs/try/`）を作った。
- `tools/smoke.mjs`・`tools/deeplink.mjs` をサンプル版に流した。
- `support-desk/` で `snow app deploy --role SUPPORT_DESK_APP_ROLE` を実行し、`SHOW APPLICATION SERVICES` で RUNNING、`snow app events` で Next.js の起動を確かめた（デプロイした URL の画面は、ログインが要るため見ていない）。
- 最後に `sql/cleanup.sql` で撤去し、`SUPPORT_DESK` で始まる DB・ウェアハウス・ロールが残っていないことを確かめた。
