-- サポートデスク (Live): knowledge gaps. Run after 03_enrich.sql.
--   snow sql -c <connection> -f sql/05_gaps.sql
-- Tickets of the last 90 days that no article answers (TICKET_INSIGHTS.KB_COVERED = FALSE) are
-- grouped into topics per product by AI_COMPLETE (claude-sonnet-4-5, one call per product).
USE ROLE SYSADMIN;
USE WAREHOUSE SUPPORT_DESK_WH;
USE DATABASE SUPPORT_DESK_DB;
ALTER SESSION SET AI_SQL_ERROR_HANDLING_USE_FAIL_ON_ERROR = FALSE;

CREATE OR REPLACE TABLE KB.GAP_CANDIDATES AS
SELECT t.TICKET_ID, t.PRODUCT_ID, t.CREATED_AT, i.TOPIC, i.SUMMARY, i.BEST_ARTICLE_ID, i.BEST_SIMILARITY
FROM CORE.TICKETS t
JOIN CORE.TICKET_INSIGHTS i ON i.TICKET_ID = t.TICKET_ID
WHERE i.KB_COVERED = FALSE
  AND i.CATEGORY IN ('使い方', '不具合・故障', '修理・保証', '配送・返品', '定期便・契約')
  AND t.CREATED_AT >= DATEADD(day, -90, '2026-12-10 10:00:00'::TIMESTAMP_NTZ)
QUALIFY ROW_NUMBER() OVER (PARTITION BY t.PRODUCT_ID ORDER BY t.CREATED_AT DESC) <= 200;

CREATE OR REPLACE TABLE KB.GAP_GROUPING AS
SELECT g.PRODUCT_ID, p.PRODUCT_NAME,
  AI_COMPLETE(
    model => 'claude-sonnet-4-5',
    prompt => 'あなたは家電メーカーのお客様相談室で FAQ を整備する担当者です。次は「' || p.PRODUCT_NAME ||
      '」についての問い合わせのうち、今のヘルプ記事では答えきれなかったものの一覧です（1 行 1 件、「問い合わせ番号: 話題 / 要約」）。' ||
      '同じ原因・同じ手順で答えられるものを 1 つの話題にまとめてください。3 件以上ある話題だけを、多い順に最大 4 つ出してください。' ||
      'title は FAQ の見出しになる 25 字以内の日本語、description は何が起きていて何が足りないかを 80 字以内で。ticket_ids には一覧にある番号だけを入れてください。\n\n' ||
      LISTAGG(g.TICKET_ID || ': ' || COALESCE(g.TOPIC, '') || ' / ' || COALESCE(g.SUMMARY, ''), '\n') WITHIN GROUP (ORDER BY g.CREATED_AT),
    response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
      'topics': {'type': 'array', 'items': {'type': 'object', 'properties': {
        'title': {'type': 'string'}, 'description': {'type': 'string'},
        'ticket_ids': {'type': 'array', 'items': {'type': 'string'}}},
        'required': ['title', 'description', 'ticket_ids']}}},
      'required': ['topics']}}
  ) AS RESULT
FROM KB.GAP_CANDIDATES g
JOIN CORE.PRODUCTS p ON p.PRODUCT_ID = g.PRODUCT_ID
GROUP BY g.PRODUCT_ID, p.PRODUCT_NAME
HAVING COUNT(*) >= 3;

-- One row per (topic, ticket); keep only ticket ids that really are candidates.
CREATE OR REPLACE TABLE KB.GAP_TOPIC_TICKETS_RAW AS
SELECT g.PRODUCT_ID, tp.INDEX AS TOPIC_INDEX, tp.VALUE:title::STRING AS TITLE, tp.VALUE:description::STRING AS DESCRIPTION,
  id.VALUE::STRING AS TICKET_ID
FROM KB.GAP_GROUPING g,
  LATERAL FLATTEN(TRY_PARSE_JSON(g.RESULT):topics) tp,
  LATERAL FLATTEN(tp.VALUE:ticket_ids) id
WHERE id.VALUE::STRING IN (SELECT TICKET_ID FROM KB.GAP_CANDIDATES);

CREATE OR REPLACE TABLE KB.GAP_TOPICS AS
WITH t AS (
  SELECT r.PRODUCT_ID, r.TOPIC_INDEX, ANY_VALUE(r.TITLE) AS TITLE, ANY_VALUE(r.DESCRIPTION) AS DESCRIPTION,
    COUNT(DISTINCT r.TICKET_ID) AS TICKET_COUNT,
    COUNT(DISTINCT IFF(c.CREATED_AT >= DATEADD(day, -14, '2026-12-10 10:00:00'::TIMESTAMP_NTZ), r.TICKET_ID, NULL)) AS LAST_14D,
    MODE(c.BEST_ARTICLE_ID) AS NEAREST_ARTICLE_ID,
    AVG(c.BEST_SIMILARITY) AS AVG_SIMILARITY,
    MIN(c.CREATED_AT) AS FIRST_SEEN, MAX(c.CREATED_AT) AS LAST_SEEN
  FROM KB.GAP_TOPIC_TICKETS_RAW r JOIN KB.GAP_CANDIDATES c ON c.TICKET_ID = r.TICKET_ID
  GROUP BY r.PRODUCT_ID, r.TOPIC_INDEX
  HAVING COUNT(DISTINCT r.TICKET_ID) >= 3
)
SELECT 'G-' || LPAD(ROW_NUMBER() OVER (ORDER BY TICKET_COUNT DESC, PRODUCT_ID, TOPIC_INDEX), 2, '0') AS TOPIC_ID, *
FROM t;

CREATE OR REPLACE TABLE KB.GAP_TICKETS AS
SELECT DISTINCT g.TOPIC_ID, r.TICKET_ID
FROM KB.GAP_TOPICS g
JOIN KB.GAP_TOPIC_TICKETS_RAW r ON r.PRODUCT_ID = g.PRODUCT_ID AND r.TOPIC_INDEX = g.TOPIC_INDEX;

SELECT TOPIC_ID, PRODUCT_ID, TITLE, TICKET_COUNT, LAST_14D, NEAREST_ARTICLE_ID, ROUND(AVG_SIMILARITY, 3) AS SIM
FROM KB.GAP_TOPICS ORDER BY TOPIC_ID;

-- Articles that may be out of date: for each article that was the closest match of 10+ inquiries in the
-- last 60 days, AI_COMPLETE reads the article and up to 30 of those inquiries and says whether customers
-- describe screens or steps that no longer match the article.
CREATE OR REPLACE TABLE KB.ARTICLE_REVIEW AS
WITH m AS (
  SELECT i.BEST_ARTICLE_ID AS ARTICLE_ID, x.TICKET_ID, x.TEXT, t.CREATED_AT
  FROM CORE.TICKET_INSIGHTS i
  JOIN CORE.TICKETS t ON t.TICKET_ID = i.TICKET_ID
  JOIN CORE.TICKET_TEXT x ON x.TICKET_ID = i.TICKET_ID
  WHERE t.CREATED_AT >= DATEADD(day, -60, '2026-12-10 10:00:00'::TIMESTAMP_NTZ)
    AND i.CATEGORY NOT IN ('お礼', 'ご意見・ご要望') AND i.BEST_ARTICLE_ID IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (PARTITION BY i.BEST_ARTICLE_ID ORDER BY t.CREATED_AT DESC) <= 30
), a AS (
  SELECT ARTICLE_ID, COUNT(*) AS N,
    LISTAGG(TICKET_ID || ': ' || LEFT(REPLACE(TEXT, '\n', ' '), 300), '\n') WITHIN GROUP (ORDER BY CREATED_AT DESC) AS SAMPLES
  FROM m GROUP BY ARTICLE_ID HAVING COUNT(*) >= 10
)
SELECT a.ARTICLE_ID, a.N AS RECENT_TICKETS,
  AI_COMPLETE(
    model => 'claude-sonnet-4-5',
    prompt => 'お客様相談室のヘルプ記事と、その記事がいちばん近いとされた最近の問い合わせです。お客様の書いている画面の名前・メニュー・手順・症状が、記事の内容と食い違っていて、記事を直す必要があるかを判定してください。' ||
      '単に記事を読んでいないだけの問い合わせは食い違いに数えません。outdated は直す必要があれば true。reason は 80 字以内の日本語。evidence_ticket_ids は根拠になる問い合わせ番号を最大 5 つ。\n\n記事 ' ||
      k.ARTICLE_ID || '「' || k.TITLE || '」（最終更新 ' || TO_VARCHAR(k.UPDATED_ON) || '）:\n' || k.BODY || '\n\n問い合わせ:\n' || a.SAMPLES,
    response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
      'outdated': {'type': 'boolean'}, 'reason': {'type': 'string'},
      'evidence_ticket_ids': {'type': 'array', 'items': {'type': 'string'}}},
      'required': ['outdated', 'reason', 'evidence_ticket_ids']}}
  ) AS RESULT
FROM a JOIN KB.ARTICLES k ON k.ARTICLE_ID = a.ARTICLE_ID;

SELECT ARTICLE_ID, RECENT_TICKETS, TRY_PARSE_JSON(RESULT):outdated::BOOLEAN AS OUTDATED, TRY_PARSE_JSON(RESULT):reason::STRING AS REASON
FROM KB.ARTICLE_REVIEW ORDER BY OUTDATED DESC, RECENT_TICKETS DESC;
