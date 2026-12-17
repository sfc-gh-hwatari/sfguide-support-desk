-- サポートデスク (Live): batch enrichment with Cortex AI Functions. Runs once after 02_load.sql
-- (about 10-15 minutes for 2,405 tickets on an XSMALL warehouse; the AI calls run in parallel).
--   snow sql -c <connection> -f sql/03_enrich.sql
-- Results are stored in tables, so the app only reads them. Batch model: claude-haiku-4-5
-- (fast, enough for one-line summaries); the app's request-time drafts use claude-sonnet-4-5.
USE ROLE SYSADMIN;
USE WAREHOUSE SUPPORT_DESK_WH;
USE DATABASE SUPPORT_DESK_DB;
-- A row the AI cannot process returns NULL instead of failing the whole statement.
ALTER SESSION SET AI_SQL_ERROR_HANDLING_USE_FAIL_ON_ERROR = FALSE;

-- 1. AI_REDACT masks names, e-mail addresses and phone numbers in what customers wrote.
--    The app shows only the masked text; if a row cannot be processed, names and e-mail
--    addresses known from CUSTOMERS are masked with plain string functions instead.
CREATE OR REPLACE TABLE CORE.MESSAGES_MASKED AS
SELECT MESSAGE_ID, TICKET_ID, SEQ, SENDER, SENT_AT,
  CASE
    WHEN SENDER <> 'customer' THEN BODY
    WHEN REDACTED IS NOT NULL THEN REDACTED
    ELSE REGEXP_REPLACE(REPLACE(REPLACE(BODY, CUSTOMER_NAME, '[NAME]'), SPLIT_PART(CUSTOMER_NAME, ' ', 1), '[NAME]'),
                        '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+', '[EMAIL]')
  END AS BODY,
  SENDER = 'customer' AND REDACTED IS NULL AS REDACT_FALLBACK
FROM (
  SELECT m.*, c.CUSTOMER_NAME,
    IFF(m.SENDER = 'customer', AI_REDACT(m.BODY, ['NAME', 'EMAIL', 'PHONE_NUMBER', 'ADDRESS'])::STRING, NULL) AS REDACTED
  FROM CORE.MESSAGES m
  JOIN CORE.TICKETS t ON t.TICKET_ID = m.TICKET_ID
  JOIN CORE.CUSTOMERS c ON c.CUSTOMER_ID = t.CUSTOMER_ID
);

-- 2. One text per ticket: subject, product and everything the customer wrote (masked).
CREATE OR REPLACE TABLE CORE.TICKET_TEXT AS
SELECT t.TICKET_ID, t.PRODUCT_ID,
  LEFT('件名: ' || t.SUBJECT || '\n製品: ' || p.PRODUCT_NAME || '\n' ||
       LISTAGG(m.BODY, '\n---\n') WITHIN GROUP (ORDER BY m.SEQ), 3000) AS TEXT
FROM CORE.TICKETS t
JOIN CORE.PRODUCTS p ON p.PRODUCT_ID = t.PRODUCT_ID
JOIN CORE.MESSAGES_MASKED m ON m.TICKET_ID = t.TICKET_ID AND m.SENDER = 'customer'
GROUP BY t.TICKET_ID, t.PRODUCT_ID, t.SUBJECT, p.PRODUCT_NAME;

-- 3. AI_CLASSIFY (category), AI_SENTIMENT (overall), AI_FILTER (safety risk) and
--    AI_COMPLETE with a JSON schema (summary and extracted facts) for every ticket.
CREATE OR REPLACE TABLE CORE.TICKET_AI_RAW AS
SELECT TICKET_ID, PRODUCT_ID,
  AI_CLASSIFY(TEXT, [
      {'label': '使い方', 'description': '製品やアプリの操作方法、設定、お手入れの方法についての質問'},
      {'label': '不具合・故障', 'description': '動かない、エラーが出る、接続が切れる、性能が落ちたなど製品やアプリの不調'},
      {'label': '修理・保証', 'description': '修理の依頼、修理の期間や料金、保証期間や保証の範囲'},
      {'label': '配送・返品', 'description': '商品が届かない、配送時の破損、付属品の不足、返品や交換の希望'},
      {'label': '定期便・契約', 'description': '交換フィルターの定期便の周期変更、支払い、解約、請求'},
      {'label': '安全', 'description': '発煙、発火、異常な発熱、焦げたにおい、蒸気の噴き出し、やけどや感電のおそれ'},
      {'label': 'ご意見・ご要望', 'description': '機能の追加や改善の要望、製品への意見'},
      {'label': 'お礼', 'description': '解決や対応へのお礼、感謝の連絡'}
    ],
    {'task_description': '家電メーカーのお客様相談室に届いた日本語の問い合わせを、いちばん当てはまる種類に分類する'}
  ):labels[0]::STRING AS CATEGORY,
  AI_SENTIMENT(TEXT):categories[0]:sentiment::STRING AS SENTIMENT,
  AI_FILTER(PROMPT('次の家電の問い合わせで、お客様は、発煙・発火・焦げたにおい・触れないほどの発熱・変色・蒸気の噴き出し・やけど・感電のどれかが実際に起きたと書いていますか？ カビや生乾きのにおい、動かない・止まらないといった動作の不調だけなら「いいえ」です。 問い合わせ: {0}', TEXT)) AS SAFETY_RISK,
  AI_COMPLETE(
    model => 'claude-haiku-4-5',
    prompt => '家電メーカーのお客様相談室に届いた問い合わせです。オペレーターが一目で状況をつかめるように、日本語で次を答えてください。' ||
      'summary: 60 字以内の要約（です・ます調にしない）。topic: 問い合わせの話題を 20 字以内で（例「充電台に戻らない」）。' ||
      'model: 型番（書かれていなければ製品名）。symptom: 症状や困りごと。since: いつからか（書かれていなければ「不明」）。' ||
      'request: お客様が求めていること。emotion: お客様の気持ちを「怒り」「不満」「不安」「ふつう」「満足」のどれか 1 つで。\n\n問い合わせ:\n' || TEXT,
    response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
      'summary': {'type': 'string'}, 'topic': {'type': 'string'}, 'model': {'type': 'string'},
      'symptom': {'type': 'string'}, 'since': {'type': 'string'}, 'request': {'type': 'string'},
      'emotion': {'type': 'string', 'enum': ['怒り', '不満', '不安', 'ふつう', '満足']}},
      'required': ['summary', 'topic', 'model', 'symptom', 'since', 'request', 'emotion']}}
  ) AS EXTRACT
FROM CORE.TICKET_TEXT;

-- 4. Knowledge coverage. AI_EMBED (voyage-multilingual-2, the same model as the Cortex Search
--    service in 04_search.sql) finds the four closest articles for each ticket, among the articles
--    of the same product category (both robot vacuums share articles) and the common ones; AI_FILTER
--    then judges whether they answer it. Tickets they do not answer feed the knowledge-gap view.
CREATE OR REPLACE TABLE KB.ARTICLE_VECTORS AS
SELECT ARTICLE_ID, PRODUCT_ID, AI_EMBED('voyage-multilingual-2', TITLE || '\n' || BODY) AS V
FROM KB.ARTICLES;

CREATE OR REPLACE TABLE CORE.TICKET_VECTORS AS
SELECT r.TICKET_ID, r.PRODUCT_ID,
  AI_EMBED('voyage-multilingual-2',
           COALESCE(TRY_PARSE_JSON(r.EXTRACT):topic::STRING, '') || '。' || COALESCE(TRY_PARSE_JSON(r.EXTRACT):summary::STRING, '')) AS V
FROM CORE.TICKET_AI_RAW r;

CREATE OR REPLACE TABLE CORE.TICKET_TOP_ARTICLES AS
SELECT t.TICKET_ID, a.ARTICLE_ID, VECTOR_COSINE_SIMILARITY(t.V, a.V) AS SIMILARITY,
  ROW_NUMBER() OVER (PARTITION BY t.TICKET_ID ORDER BY SIMILARITY DESC) AS RANK
FROM CORE.TICKET_VECTORS t
JOIN CORE.PRODUCTS tp ON tp.PRODUCT_ID = t.PRODUCT_ID
JOIN (SELECT v.*, COALESCE(p.CATEGORY, '共通') AS PRODUCT_CATEGORY
      FROM KB.ARTICLE_VECTORS v LEFT JOIN CORE.PRODUCTS p ON p.PRODUCT_ID = v.PRODUCT_ID) a
  ON a.PRODUCT_CATEGORY IN (tp.CATEGORY, '共通')
QUALIFY RANK <= 4;

CREATE OR REPLACE TABLE CORE.TICKET_COVERAGE AS
WITH top AS (
  SELECT k.TICKET_ID,
    MAX(IFF(k.RANK = 1, k.ARTICLE_ID, NULL)) AS ARTICLE_ID,
    MAX(IFF(k.RANK = 1, k.SIMILARITY, NULL)) AS SIMILARITY,
    LISTAGG('[' || a.ARTICLE_ID || '] ' || a.TITLE || '\n' || a.BODY, '\n\n') WITHIN GROUP (ORDER BY k.RANK) AS ARTICLES
  FROM CORE.TICKET_TOP_ARTICLES k JOIN KB.ARTICLES a ON a.ARTICLE_ID = k.ARTICLE_ID
  GROUP BY k.TICKET_ID
)
SELECT top.TICKET_ID, top.ARTICLE_ID, top.SIMILARITY,
  AI_FILTER(PROMPT('オペレーターが次のヘルプ記事のどれかを案内すれば、お客様の問い合わせに答えられますか？ 記事に答えの中心になる情報があれば「はい」です。記事に書かれた画面の名前や手順がお客様の状況と食い違う場合や、お客様の症状の原因にどの記事も触れていない場合は「いいえ」です。\n記事:\n{0}\n\n問い合わせ:\n{1}',
    top.ARTICLES, x.TEXT)) AS KB_COVERED
FROM top
JOIN CORE.TICKET_TEXT x ON x.TICKET_ID = top.TICKET_ID
JOIN CORE.TICKET_AI_RAW r ON r.TICKET_ID = top.TICKET_ID
WHERE r.CATEGORY NOT IN ('お礼', 'ご意見・ご要望');

-- 5. The table the app reads.
CREATE OR REPLACE TABLE CORE.TICKET_INSIGHTS AS
SELECT r.TICKET_ID,
  COALESCE(r.CATEGORY, '使い方') AS CATEGORY,
  COALESCE(r.SENTIMENT, 'unknown') AS SENTIMENT,
  -- Safety: AI_FILTER says it happened, or AI_CLASSIFY put the ticket in 安全. Either one is enough.
  COALESCE(r.SAFETY_RISK, FALSE) OR COALESCE(r.CATEGORY = '安全', FALSE) AS SAFETY_RISK,
  e.J:summary::STRING AS SUMMARY,
  e.J:topic::STRING AS TOPIC,
  e.J:model::STRING AS MODEL_TEXT,
  e.J:symptom::STRING AS SYMPTOM,
  e.J:since::STRING AS SINCE,
  e.J:request::STRING AS REQUEST,
  e.J:emotion::STRING AS EMOTION,
  c.ARTICLE_ID AS BEST_ARTICLE_ID,
  c.SIMILARITY AS BEST_SIMILARITY,
  c.KB_COVERED
FROM CORE.TICKET_AI_RAW r
LEFT JOIN (SELECT TICKET_ID, TRY_PARSE_JSON(EXTRACT) AS J FROM CORE.TICKET_AI_RAW) e ON e.TICKET_ID = r.TICKET_ID
LEFT JOIN CORE.TICKET_COVERAGE c ON c.TICKET_ID = r.TICKET_ID;

SELECT CATEGORY, COUNT(*) AS N, COUNT_IF(SAFETY_RISK) AS SAFETY, COUNT_IF(KB_COVERED = FALSE) AS NOT_COVERED,
  COUNT_IF(SUMMARY IS NULL) AS NO_SUMMARY
FROM CORE.TICKET_INSIGHTS GROUP BY CATEGORY ORDER BY N DESC;
