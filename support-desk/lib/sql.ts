/**
 * Every SQL statement the app runs, as named constants. Values always arrive as bind variables (?);
 * the only identifier spliced in is the database name, validated in db().
 */
const IDENT = /^[A-Z0-9_]+(\.[A-Z0-9_]+){0,2}$/;

export function db(): string {
  const name = (process.env.SUPPORT_DESK_DATABASE ?? 'SUPPORT_DESK_DB').toUpperCase();
  if (!IDENT.test(name)) throw new Error('SUPPORT_DESK_DATABASE must be a plain identifier');
  return name;
}

// Request-time model for drafts (AI_COMPLETE). The batch in sql/03_enrich.sql uses claude-haiku-4-5.
export const DRAFT_MODEL = 'claude-sonnet-4-5';

const TS = (col: string) => `TO_VARCHAR(${col}, 'YYYY-MM-DD HH24:MI:SS')`;

const TICKET_COLUMNS = (d: string) => `
  v.TICKET_ID, v.SUBJECT, v.PRODUCT_ID, v.PRODUCT_NAME, v.CHANNEL, ${TS('v.CREATED_AT')} AS CREATED_AT, v.STATUS,
  v.ASSIGNEE_ID, v.ASSIGNEE_NAME, v.CUSTOMER_ID, v.CUSTOMER_NAME, v.CATEGORY, v.SENTIMENT, v.EMOTION, v.SAFETY_RISK,
  v.ESCALATED, v.SUMMARY, v.SLA_HOURS, ${TS('v.SLA_DUE_AT')} AS SLA_DUE_AT, ${TS('v.FIRST_RESPONSE_AT')} AS FIRST_RESPONSE_AT,
  DATEDIFF(minute, a.AS_OF, v.SLA_DUE_AT) AS MINUTES_LEFT, COALESCE(rc.N, 0) AS RECENT_CONTACTS`;

// V_TICKETS with the as-of time and each customer's number of inquiries in the last 7 days.
const FROM_TICKETS = (d: string) => `
${d}.CORE.V_TICKETS v
CROSS JOIN ${d}.CORE.V_AS_OF a
LEFT JOIN (
  SELECT t2.CUSTOMER_ID, COUNT(*) AS N FROM ${d}.CORE.TICKETS t2, ${d}.CORE.V_AS_OF a2
  WHERE t2.CREATED_AT > DATEADD(day, -7, a2.AS_OF) AND t2.CREATED_AT <= a2.AS_OF GROUP BY t2.CUSTOMER_ID
) rc ON rc.CUSTOMER_ID = v.CUSTOMER_ID`;

export const SQL = {
  asOf: (d: string) => `SELECT ${TS('AS_OF')} AS AS_OF FROM ${d}.CORE.V_AS_OF`,

  inbox: (d: string) => `
SELECT ${TICKET_COLUMNS(d)}
FROM ${FROM_TICKETS(d)}
WHERE v.STATUS IN ('新規', '対応中', '保留')`,

  statusCounts: (d: string) => `
SELECT v.STATUS, COUNT(*) AS N FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.STATUS <> '解決' OR v.RESOLVED_AT > DATEADD(day, -7, a.AS_OF)
GROUP BY v.STATUS`,

  ticket: (d: string) => `
SELECT ${TICKET_COLUMNS(d)}, v.TOPIC, v.MODEL_TEXT, v.SYMPTOM, v.SINCE, v.REQUEST, v.CSAT,
  ${TS('v.RESOLVED_AT')} AS RESOLVED_AT, v.ORDER_ID
FROM ${FROM_TICKETS(d)}
WHERE v.TICKET_ID = ?`,

  thread: (d: string) => `
SELECT MESSAGE_ID, SENDER, ${TS('SENT_AT')} AS SENT_AT, BODY, FROM_APP
FROM ${d}.CORE.V_THREAD WHERE TICKET_ID = ? ORDER BY SEQ`,

  customer: (d: string) => `
SELECT CUSTOMER_ID, CUSTOMER_NAME, EMAIL, TO_VARCHAR(CUSTOMER_SINCE) AS CUSTOMER_SINCE
FROM ${d}.CORE.CUSTOMERS WHERE CUSTOMER_ID = ?`,

  customerOrders: (d: string) => `
SELECT o.ORDER_ID, p.PRODUCT_NAME, TO_VARCHAR(o.PURCHASED_AT, 'YYYY-MM-DD') AS PURCHASED_AT, o.SALES_CHANNEL,
  TO_VARCHAR(o.WARRANTY_UNTIL) AS WARRANTY_UNTIL, o.EXTENDED_WARRANTY, o.SUBSCRIPTION_CYCLE
FROM ${d}.CORE.ORDERS o JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = o.PRODUCT_ID
WHERE o.CUSTOMER_ID = ? ORDER BY o.PURCHASED_AT DESC`,

  customerTickets: (d: string) => `
SELECT TICKET_ID, SUBJECT, ${TS('CREATED_AT')} AS CREATED_AT, STATUS, CATEGORY
FROM ${d}.CORE.V_TICKETS WHERE CUSTOMER_ID = ? AND TICKET_ID <> ? ORDER BY CREATED_AT DESC LIMIT 10`,

  agents: (d: string) => `SELECT AGENT_ID, AGENT_NAME, TEAM FROM ${d}.CORE.AGENTS ORDER BY AGENT_ID`,

  // Cortex Search from SQL. The whole request (query text included) is one bound JSON string.
  search: (d: string) => `SELECT SNOWFLAKE.CORTEX.SEARCH_PREVIEW('${d}.KB.KB_SEARCH', ?) AS R`,

  articlesByIds: (d: string, n: number) => `
SELECT ARTICLE_ID, TITLE, BODY, TO_VARCHAR(UPDATED_ON) AS UPDATED_ON FROM ${d}.KB.ARTICLES
WHERE ARTICLE_ID IN (${Array.from({ length: n }, () => '?').join(', ')})`,

  articles: (d: string) => `
SELECT a.ARTICLE_ID, a.TITLE, a.PRODUCT_ID, COALESCE(p.PRODUCT_NAME, '共通') AS PRODUCT_NAME, a.ARTICLE_TYPE,
  TO_VARCHAR(a.UPDATED_ON) AS UPDATED_ON, LENGTH(a.BODY) AS CHARS
FROM ${d}.KB.ARTICLES a LEFT JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = a.PRODUCT_ID
ORDER BY a.ARTICLE_ID`,

  article: (d: string) => `
SELECT a.ARTICLE_ID, a.TITLE, a.BODY, a.PRODUCT_ID, COALESCE(p.PRODUCT_NAME, '共通') AS PRODUCT_NAME, a.ARTICLE_TYPE,
  TO_VARCHAR(a.UPDATED_ON) AS UPDATED_ON, LENGTH(a.BODY) AS CHARS,
  COALESCE(m.BEST_MATCH, 0) AS BEST_MATCH, COALESCE(m.NOT_COVERED, 0) AS NOT_COVERED
FROM ${d}.KB.ARTICLES a
LEFT JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = a.PRODUCT_ID
LEFT JOIN (
  SELECT v.BEST_ARTICLE_ID, COUNT(*) AS BEST_MATCH, COUNT_IF(v.KB_COVERED = FALSE) AS NOT_COVERED
  FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF s
  WHERE v.CREATED_AT >= DATEADD(day, -90, s.AS_OF) GROUP BY v.BEST_ARTICLE_ID
) m ON m.BEST_ARTICLE_ID = a.ARTICLE_ID
WHERE a.ARTICLE_ID = ?`,

  draft: () => `
SELECT AI_COMPLETE(
  model => '${DRAFT_MODEL}',
  prompt => ?,
  model_parameters => {'temperature': 0.2, 'max_tokens': 1800},
  response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
    'draft': {'type': 'string'},
    'cited_article_ids': {'type': 'array', 'items': {'type': 'string'}},
    'missing_info': {'type': 'array', 'items': {'type': 'string'}},
    'tone': {'type': 'string'}},
    'required': ['draft', 'cited_article_ids', 'missing_info', 'tone']}}
) AS R`,

  insertAction: (d: string) => `
INSERT INTO ${d}.CORE.TICKET_ACTIONS (TICKET_ID, ACTION, BODY, NEW_STATUS, ASSIGNEE_ID) VALUES (?, ?, ?, ?, ?)`,

  products: (d: string) => `SELECT PRODUCT_ID, PRODUCT_NAME FROM ${d}.CORE.PRODUCTS ORDER BY PRODUCT_ID`,

  // Week 0 = the 7 days up to the as-of time, week 1 = the 7 days before, ...
  vocVolume: (d: string) => `
SELECT FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) AS WEEK, v.CATEGORY, COUNT(*) AS N
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -84, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
GROUP BY 1, 2`,

  vocSentiment: (d: string) => `
SELECT FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) AS WEEK,
  COUNT_IF(v.SENTIMENT = 'positive') AS POSITIVE, COUNT_IF(v.SENTIMENT = 'negative') AS NEGATIVE,
  COUNT_IF(v.SENTIMENT = 'neutral') AS NEUTRAL, COUNT_IF(v.SENTIMENT = 'mixed') AS MIXED
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -84, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
GROUP BY 1`,

  // Weekly counts per product x category for the last 9 weeks (emerging-issue score in lib/desk.ts).
  vocEmerging: (d: string) => `
SELECT v.PRODUCT_ID, v.PRODUCT_NAME, v.CATEGORY, FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) AS WEEK, COUNT(*) AS N
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -63, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
  AND v.CATEGORY NOT IN ('お礼')
GROUP BY 1, 2, 3, 4`,

  vocQuotes: (d: string) => `
SELECT v.TICKET_ID, LEFT(m.BODY, 160) AS TEXT, v.SENTIMENT, v.CATEGORY,
  COUNT(*) OVER () AS TICKET_COUNT
FROM ${d}.CORE.V_TICKETS v
JOIN ${d}.CORE.MESSAGES_MASKED m ON m.TICKET_ID = v.TICKET_ID AND m.SEQ = 1, ${d}.CORE.V_AS_OF a
WHERE v.PRODUCT_ID = ? AND FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) = ? AND v.CREATED_AT <= a.AS_OF
ORDER BY IFF(v.SENTIMENT = 'negative', 0, IFF(v.SENTIMENT = 'mixed', 1, 2)), LENGTH(m.BODY) DESC, v.TICKET_ID
LIMIT 40`,

  vocSummaryCached: (d: string) => `
SELECT SUMMARY, TICKET_COUNT FROM ${d}.CORE.VOC_SUMMARIES WHERE WEEK_INDEX = ? AND PRODUCT_ID = ?`,

  // AI_AGG reads every inquiry of the week for the product (masked text) and writes one summary.
  vocSummary: (d: string) => `
SELECT AI_AGG(
  '問い合わせ ' || v.TICKET_ID || '（' || v.CATEGORY || '）: ' || LEFT(m.BODY, 600),
  'You are reading one week of customer support inquiries (in Japanese) about one home appliance product. Write a summary in Japanese for the quality-assurance and product-planning team, in です・ます style: first one sentence on the overall picture, then 3 to 5 bullet points (each starting with "- ") on what customers report most, any safety concerns, and requests. Do not write numbers of inquiries (the screen shows the exact count); use words like 「多く」「一部」 instead. Do not include personal names.'
) AS SUMMARY, COUNT(*) AS TICKET_COUNT
FROM ${d}.CORE.V_TICKETS v
JOIN ${d}.CORE.MESSAGES_MASKED m ON m.TICKET_ID = v.TICKET_ID AND m.SEQ = 1, ${d}.CORE.V_AS_OF a
WHERE v.PRODUCT_ID = ? AND FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) = ? AND v.CREATED_AT <= a.AS_OF`,

  vocSummarySave: (d: string) => `
MERGE INTO ${d}.CORE.VOC_SUMMARIES s
USING (SELECT ? AS WEEK_INDEX, ? AS PRODUCT_ID, ? AS SUMMARY, ? AS TICKET_COUNT) n
ON s.WEEK_INDEX = n.WEEK_INDEX AND s.PRODUCT_ID = n.PRODUCT_ID
WHEN MATCHED THEN UPDATE SET SUMMARY = n.SUMMARY, TICKET_COUNT = n.TICKET_COUNT
WHEN NOT MATCHED THEN INSERT (WEEK_INDEX, PRODUCT_ID, SUMMARY, TICKET_COUNT) VALUES (n.WEEK_INDEX, n.PRODUCT_ID, n.SUMMARY, n.TICKET_COUNT)`,

  gapTopics: (d: string) => `
SELECT g.TOPIC_ID, g.PRODUCT_ID, p.PRODUCT_NAME, g.TITLE, g.DESCRIPTION, g.TICKET_COUNT, g.LAST_14D,
  ${TS('g.FIRST_SEEN')} AS FIRST_SEEN, ${TS('g.LAST_SEEN')} AS LAST_SEEN,
  g.NEAREST_ARTICLE_ID, a.TITLE AS NEAREST_TITLE, TO_VARCHAR(a.UPDATED_ON) AS NEAREST_UPDATED, g.AVG_SIMILARITY
FROM ${d}.KB.GAP_TOPICS g
JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = g.PRODUCT_ID
LEFT JOIN ${d}.KB.ARTICLES a ON a.ARTICLE_ID = g.NEAREST_ARTICLE_ID
ORDER BY g.LAST_14D DESC, g.TICKET_COUNT DESC`,

  gapExamples: (d: string) => `
SELECT gt.TOPIC_ID, v.TICKET_ID, v.SUBJECT, v.SUMMARY, ${TS('v.CREATED_AT')} AS CREATED_AT, v.STATUS
FROM ${d}.KB.GAP_TICKETS gt JOIN ${d}.CORE.V_TICKETS v ON v.TICKET_ID = gt.TICKET_ID
QUALIFY ROW_NUMBER() OVER (PARTITION BY gt.TOPIC_ID ORDER BY v.CREATED_AT DESC) <= 4`,

  gapStats: (d: string) => `
SELECT COUNT(*) AS JUDGED, COUNT_IF(v.KB_COVERED) AS COVERED, COUNT_IF(v.KB_COVERED = FALSE) AS NOT_COVERED
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.KB_COVERED IS NOT NULL AND v.CREATED_AT >= DATEADD(day, -90, a.AS_OF)`,

  articleReviews: (d: string) => `
SELECT r.ARTICLE_ID, a.TITLE, COALESCE(p.PRODUCT_NAME, '共通') AS PRODUCT_NAME, TO_VARCHAR(a.UPDATED_ON) AS UPDATED_ON,
  r.RECENT_TICKETS, TRY_PARSE_JSON(r.RESULT):reason::STRING AS REASON, TRY_PARSE_JSON(r.RESULT):evidence_ticket_ids AS EVIDENCE
FROM ${d}.KB.ARTICLE_REVIEW r
JOIN ${d}.KB.ARTICLES a ON a.ARTICLE_ID = r.ARTICLE_ID
LEFT JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = a.PRODUCT_ID
WHERE TRY_PARSE_JSON(r.RESULT):outdated::BOOLEAN
ORDER BY r.RECENT_TICKETS DESC, r.ARTICLE_ID`,

  ticketSubjects: (d: string, n: number) => `
SELECT TICKET_ID, SUBJECT, SUMMARY FROM ${d}.CORE.V_TICKETS WHERE TICKET_ID IN (${Array.from({ length: n }, () => '?').join(', ')})`,

  gapDrafts: (d: string) => `
SELECT DRAFT_ID, TOPIC_ID, TITLE, ${TS('SAVED_AT')} AS SAVED_AT FROM ${d}.KB.ARTICLE_DRAFTS ORDER BY SAVED_AT DESC`,

  gapTopic: (d: string) => `
SELECT g.TOPIC_ID, p.PRODUCT_NAME, g.TITLE, g.DESCRIPTION, g.NEAREST_ARTICLE_ID, g.AVG_SIMILARITY,
  a.TITLE AS NEAREST_TITLE, a.BODY AS NEAREST_BODY, s.SUMMARIES
FROM ${d}.KB.GAP_TOPICS g
JOIN ${d}.CORE.PRODUCTS p ON p.PRODUCT_ID = g.PRODUCT_ID
LEFT JOIN ${d}.KB.ARTICLES a ON a.ARTICLE_ID = g.NEAREST_ARTICLE_ID
LEFT JOIN (
  SELECT gt.TOPIC_ID, LISTAGG('- ' || COALESCE(v.SUMMARY, v.SUBJECT), '\\n') WITHIN GROUP (ORDER BY v.CREATED_AT DESC) AS SUMMARIES
  FROM ${d}.KB.GAP_TICKETS gt JOIN ${d}.CORE.V_TICKETS v ON v.TICKET_ID = gt.TICKET_ID GROUP BY gt.TOPIC_ID
) s ON s.TOPIC_ID = g.TOPIC_ID
WHERE g.TOPIC_ID = ?`,

  faqDraft: () => `
SELECT AI_COMPLETE(
  model => '${DRAFT_MODEL}',
  prompt => ?,
  model_parameters => {'temperature': 0.2, 'max_tokens': 1800},
  response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
    'title': {'type': 'string'}, 'summary': {'type': 'string'},
    'steps': {'type': 'array', 'items': {'type': 'string'}},
    'when_to_contact': {'type': 'string'}},
    'required': ['title', 'summary', 'steps', 'when_to_contact']}}
) AS R`,

  saveDraft: (d: string) => `
INSERT INTO ${d}.KB.ARTICLE_DRAFTS (TOPIC_ID, TITLE, BODY, BASED_ON_ARTICLE) VALUES (?, ?, ?, ?)`,

  lastDraft: (d: string) => `
SELECT DRAFT_ID, ${TS('SAVED_AT')} AS SAVED_AT FROM ${d}.KB.ARTICLE_DRAFTS WHERE TOPIC_ID = ? ORDER BY SAVED_AT DESC LIMIT 1`,

  opsWeekly: (d: string) => `
SELECT FLOOR(DATEDIFF(minute, v.CREATED_AT, a.AS_OF) / 10080) AS WEEK, COUNT(*) AS TICKETS,
  MEDIAN(DATEDIFF(minute, v.CREATED_AT, v.FIRST_RESPONSE_AT)) / 60 AS MEDIAN_FRT_H,
  COUNT_IF(COALESCE(v.FIRST_RESPONSE_AT, a.AS_OF) > v.SLA_DUE_AT) AS BREACHES,
  AVG(v.CSAT) AS CSAT
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -84, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
GROUP BY 1`,

  // Open tickets at the end of each of the last 12 weeks.
  opsBacklog: (d: string) => `
WITH w AS (SELECT ROW_NUMBER() OVER (ORDER BY SEQ4()) - 1 AS WEEK FROM TABLE(GENERATOR(ROWCOUNT => 12)))
SELECT w.WEEK, COUNT(v.TICKET_ID) AS BACKLOG
FROM w CROSS JOIN ${d}.CORE.V_AS_OF a
LEFT JOIN ${d}.CORE.V_TICKETS v
  ON v.CREATED_AT <= DATEADD(minute, -10080 * w.WEEK, a.AS_OF)
 AND (v.RESOLVED_AT IS NULL OR v.RESOLVED_AT > DATEADD(minute, -10080 * w.WEEK, a.AS_OF))
 AND v.CREATED_AT > DATEADD(day, -180, a.AS_OF)
GROUP BY w.WEEK`,

  opsKpis: (d: string) => `
SELECT
  MEDIAN(DATEDIFF(minute, v.CREATED_AT, v.FIRST_RESPONSE_AT)) / 60 AS MEDIAN_FRT_H,
  COUNT_IF(COALESCE(v.FIRST_RESPONSE_AT, a.AS_OF) > v.SLA_DUE_AT) / NULLIF(COUNT(*), 0) AS BREACH_RATE,
  MEDIAN(DATEDIFF(minute, v.CREATED_AT, v.RESOLVED_AT)) / 60 AS MEDIAN_RES_H,
  AVG(v.CSAT) AS CSAT, COUNT(v.CSAT) AS CSAT_N
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -30, a.AS_OF) AND v.CREATED_AT <= a.AS_OF`,

  opsByChannel: (d: string) => `
SELECT v.CHANNEL, COUNT(*) AS TICKETS, MEDIAN(DATEDIFF(minute, v.CREATED_AT, v.FIRST_RESPONSE_AT)) / 60 AS MEDIAN_FRT_H,
  AVG(v.CSAT) AS CSAT, COUNT_IF(COALESCE(v.FIRST_RESPONSE_AT, a.AS_OF) > v.SLA_DUE_AT) AS BREACHES
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -30, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
GROUP BY v.CHANNEL ORDER BY TICKETS DESC`,

  opsByCategory: (d: string) => `
SELECT v.CATEGORY, COUNT(*) AS TICKETS, MEDIAN(DATEDIFF(minute, v.CREATED_AT, v.RESOLVED_AT)) / 60 AS MEDIAN_RES_H, AVG(v.CSAT) AS CSAT
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -30, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
GROUP BY v.CATEGORY ORDER BY TICKETS DESC`,

  opsBreaches: (d: string) => `
SELECT v.TICKET_ID, v.SUBJECT, v.CHANNEL, ${TS('v.CREATED_AT')} AS CREATED_AT, v.SLA_HOURS,
  ${TS('v.FIRST_RESPONSE_AT')} AS FIRST_RESPONSE_AT,
  DATEDIFF(minute, v.SLA_DUE_AT, COALESCE(v.FIRST_RESPONSE_AT, a.AS_OF)) / 60 AS HOURS_LATE, v.STATUS
FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
WHERE v.CREATED_AT > DATEADD(day, -14, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
  AND COALESCE(v.FIRST_RESPONSE_AT, a.AS_OF) > v.SLA_DUE_AT
ORDER BY v.STATUS = '解決', HOURS_LATE DESC LIMIT 10`,

  // Customers who contacted us 3+ times within 7 days in the last 30 days, mostly in a negative tone.
  watch: (d: string) => `
WITH recent AS (
  SELECT v.* FROM ${d}.CORE.V_TICKETS v, ${d}.CORE.V_AS_OF a
  WHERE v.CREATED_AT > DATEADD(day, -30, a.AS_OF) AND v.CREATED_AT <= a.AS_OF
), win AS (
  SELECT r1.CUSTOMER_ID, r1.TICKET_ID, COUNT(r2.TICKET_ID) AS IN_7D
  FROM recent r1 JOIN recent r2
    ON r2.CUSTOMER_ID = r1.CUSTOMER_ID AND r2.CREATED_AT BETWEEN DATEADD(day, -7, r1.CREATED_AT) AND r1.CREATED_AT
  GROUP BY 1, 2
), c AS (
  SELECT CUSTOMER_ID, MAX(IN_7D) AS CONTACTS FROM win GROUP BY 1 HAVING MAX(IN_7D) >= 3
)
SELECT c.CUSTOMER_ID, c.CONTACTS, r.CUSTOMER_NAME, r.TICKET_ID, r.SUBJECT, ${TS('r.CREATED_AT')} AS CREATED_AT, r.STATUS,
  r.SENTIMENT, r.EMOTION, r.SUMMARY, r.PRODUCT_NAME
FROM c JOIN recent r ON r.CUSTOMER_ID = c.CUSTOMER_ID
ORDER BY c.CUSTOMER_ID, r.CREATED_AT`,
};
