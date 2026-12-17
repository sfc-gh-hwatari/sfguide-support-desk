/**
 * Data access for サポートデスク (server only). Reads the views in SUPPORT_DESK_DB (sql/06_app.sql),
 * queries Cortex Search, and calls AI_COMPLETE / AI_AGG at request time. User input is always bound.
 */
import { snowflake } from '@/lib/snowflake';
import { db, DRAFT_MODEL, SQL } from '@/lib/sql';
import type {
  ActionResult,
  AnswerDraft,
  ArticleDetail,
  ArticleSummary,
  FaqDraft,
  GapsData,
  GapTopic,
  InboxData,
  KnowledgeHit,
  KnowledgeHits,
  OpsData,
  Sentiment,
  SlaState,
  Status,
  TicketDetail,
  TicketRow,
  VocData,
  VocQuotes,
  VocSummary,
  WatchData,
} from '@/lib/types';
import { weekLabel } from '@/lib/format';

type Row = Record<string, unknown>;

// The person using the app (a first-line operator in the synthetic data).
export const VIEWER = { id: 'A01', name: '佐々木 美咲' };

// ---------------------------------------------------------------------------
// value helpers (NUMBER arrives as a string, BOOLEAN as a boolean or a string)
// ---------------------------------------------------------------------------
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const opt = (v: unknown) => {
  const s = str(v).trim();
  return s === '' ? null : s;
};
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const optNum = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const bool = (v: unknown) => v === true || v === 'true' || v === 'TRUE' || v === 1 || v === '1';
const json = (v: unknown): unknown => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return v;
  try {
    const parsed: unknown = JSON.parse(v);
    // AI_COMPLETE sometimes returns a JSON string that itself holds the JSON object.
    return typeof parsed === 'string' ? json(parsed) : parsed;
  } catch {
    return null;
  }
};
const status = (v: unknown): Status => (['新規', '対応中', '保留', '解決'].includes(str(v)) ? (str(v) as Status) : '対応中');
const sentiment = (v: unknown): Sentiment =>
  (['positive', 'negative', 'neutral', 'mixed'].includes(str(v)) ? str(v) : 'unknown') as Sentiment;

async function q(sql: string, binds?: unknown[]): Promise<Row[]> {
  const result = await snowflake.query(sql, binds ? { binds: binds as never } : undefined);
  return result.rows as Row[];
}

async function asOf(): Promise<string> {
  const rows = await q(SQL.asOf(db()));
  return str(rows[0]?.AS_OF);
}

// ---------------------------------------------------------------------------
// tickets
// ---------------------------------------------------------------------------
function ticketRow(r: Row): TicketRow {
  const firstResponseAt = opt(r.FIRST_RESPONSE_AT);
  const minutesLeft = num(r.MINUTES_LEFT);
  const st = status(r.STATUS);
  const safety = bool(r.SAFETY_RISK);
  const slaState: SlaState = firstResponseAt
    ? '応答済み'
    : minutesLeft < 0
      ? '超過'
      : minutesLeft <= 240
        ? '残りわずか'
        : '期限内';
  const s = sentiment(r.SENTIMENT);
  const emotion = str(r.EMOTION) || 'ふつう';
  const recent = num(r.RECENT_CONTACTS);
  // Queue order: safety first, then overdue SLA, then due soon / upset or repeating customers.
  let priority: TicketRow['priority'] = 4;
  let reason = '';
  if (safety && st !== '解決') {
    priority = 1;
    reason = '安全にかかわる可能性';
  } else if (slaState === '超過' && st !== '解決') {
    priority = 2;
    reason = '初回応答の期限を超過';
  } else if (st !== '解決' && (slaState === '残りわずか' || emotion === '怒り' || (recent >= 3 && s === 'negative'))) {
    priority = 3;
    reason = slaState === '残りわずか' ? '初回応答の期限が近い' : emotion === '怒り' ? 'お客様が強く不満' : '7 日で 3 回以上の問い合わせ';
  }
  return {
    id: str(r.TICKET_ID),
    subject: str(r.SUBJECT),
    productId: str(r.PRODUCT_ID),
    productName: str(r.PRODUCT_NAME),
    channel: str(r.CHANNEL),
    createdAt: str(r.CREATED_AT),
    status: st,
    assigneeId: opt(r.ASSIGNEE_ID),
    assigneeName: opt(r.ASSIGNEE_NAME),
    customerId: str(r.CUSTOMER_ID),
    customerName: str(r.CUSTOMER_NAME),
    category: str(r.CATEGORY) || '使い方',
    sentiment: s,
    emotion,
    safety,
    escalated: bool(r.ESCALATED),
    summary: str(r.SUMMARY),
    slaHours: num(r.SLA_HOURS),
    slaDueAt: str(r.SLA_DUE_AT),
    firstResponseAt,
    minutesLeft,
    slaState,
    recentContacts: recent,
    priority,
    priorityReason: reason,
  };
}

export function sortQueue(rows: TicketRow[]): TicketRow[] {
  const statusOrder: Record<Status, number> = { 新規: 0, 対応中: 1, 保留: 2, 解決: 3 };
  return [...rows].sort(
    (a, b) =>
      a.priority - b.priority ||
      statusOrder[a.status] - statusOrder[b.status] ||
      (a.firstResponseAt ? 1 : 0) - (b.firstResponseAt ? 1 : 0) ||
      a.minutesLeft - b.minutesLeft ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

export async function getInbox(): Promise<InboxData> {
  const d = db();
  const [as, rows, counts] = await Promise.all([asOf(), q(SQL.inbox(d)), q(SQL.statusCounts(d))]);
  const c: Record<Status, number> = { 新規: 0, 対応中: 0, 保留: 0, 解決: 0 };
  for (const r of counts) c[status(r.STATUS)] = num(r.N);
  return { asOf: as, viewer: VIEWER, counts: c, tickets: sortQueue(rows.map(ticketRow)) };
}

export async function getTicket(id: string): Promise<TicketDetail | null> {
  const d = db();
  const [as, rows] = await Promise.all([asOf(), q(SQL.ticket(d), [id])]);
  const r = rows[0];
  if (!r) return null;
  const base = ticketRow(r);
  const [thread, cust, orders, others, agents] = await Promise.all([
    q(SQL.thread(d), [id]),
    q(SQL.customer(d), [base.customerId]),
    q(SQL.customerOrders(d), [base.customerId]),
    q(SQL.customerTickets(d), [base.customerId, id]),
    q(SQL.agents(d)),
  ]);
  const c = cust[0] ?? {};
  return {
    asOf: as,
    ticket: {
      ...base,
      topic: str(r.TOPIC),
      modelText: str(r.MODEL_TEXT),
      symptom: str(r.SYMPTOM),
      since: str(r.SINCE),
      request: str(r.REQUEST),
      csat: optNum(r.CSAT),
      resolvedAt: opt(r.RESOLVED_AT),
      orderId: opt(r.ORDER_ID),
    },
    thread: thread.map((m) => ({
      id: str(m.MESSAGE_ID),
      sender: str(m.SENDER) === 'agent' ? 'agent' : 'customer',
      sentAt: str(m.SENT_AT),
      body: str(m.BODY),
      fromApp: bool(m.FROM_APP),
    })),
    customer: {
      id: base.customerId,
      name: str(c.CUSTOMER_NAME),
      email: str(c.EMAIL),
      since: str(c.CUSTOMER_SINCE),
      orders: orders.map((o) => ({
        id: str(o.ORDER_ID),
        productName: str(o.PRODUCT_NAME),
        purchasedAt: str(o.PURCHASED_AT),
        channel: str(o.SALES_CHANNEL),
        warrantyUntil: opt(o.WARRANTY_UNTIL),
        extended: bool(o.EXTENDED_WARRANTY),
        cycle: opt(o.SUBSCRIPTION_CYCLE),
      })),
      tickets: others.map((t) => ({
        id: str(t.TICKET_ID),
        subject: str(t.SUBJECT),
        createdAt: str(t.CREATED_AT),
        status: status(t.STATUS),
        category: str(t.CATEGORY),
      })),
    },
    agents: agents.map((a) => ({ id: str(a.AGENT_ID), name: str(a.AGENT_NAME), team: str(a.TEAM) })),
  };
}

// ---------------------------------------------------------------------------
// Cortex Search
// ---------------------------------------------------------------------------
const SEARCH_COLUMNS = ['ARTICLE_ID', 'TITLE', 'PRODUCT_ID', 'ARTICLE_TYPE', 'UPDATED_ON', 'SEARCH_TEXT'];

async function search(query: string, productId: string | null, limit: number): Promise<KnowledgeHit[]> {
  const request: Record<string, unknown> = { query, columns: SEARCH_COLUMNS, limit };
  if (productId) request.filter = { '@or': [{ '@eq': { PRODUCT_ID: productId } }, { '@eq': { PRODUCT_ID: 'COMMON' } }] };
  const rows = await q(SQL.search(db()), [JSON.stringify(request)]);
  const parsed = json(rows[0]?.R) as { results?: Row[] } | null;
  return (parsed?.results ?? []).map((h) => {
    const text = str(h.SEARCH_TEXT);
    const title = str(h.TITLE);
    const body = text.startsWith(title) ? text.slice(title.length).trim() : text;
    const scores = (h['@scores'] ?? null) as Record<string, unknown> | null;
    return {
      id: str(h.ARTICLE_ID),
      title,
      productId: str(h.PRODUCT_ID),
      type: str(h.ARTICLE_TYPE),
      updatedOn: str(h.UPDATED_ON),
      snippet: body.slice(0, 180),
      score: scores ? optNum(scores.cosine_similarity) : null,
    };
  });
}

function ticketQuery(t: { summary: string; symptom?: string; subject: string }): string {
  return [t.summary || t.subject, t.symptom].filter(Boolean).join(' ').slice(0, 400);
}

export async function getTicketKnowledge(id: string): Promise<KnowledgeHits | null> {
  const rows = await q(SQL.ticket(db()), [id]);
  const r = rows[0];
  if (!r) return null;
  const query = ticketQuery({ summary: str(r.SUMMARY), symptom: str(r.SYMPTOM), subject: str(r.SUBJECT) });
  return { query, hits: await search(query, str(r.PRODUCT_ID), 5) };
}

export async function searchKnowledge(query: string, productId: string | null): Promise<KnowledgeHits> {
  return { query, hits: await search(query, productId, 8) };
}

export async function listArticles(): Promise<ArticleSummary[]> {
  const rows = await q(SQL.articles(db()));
  return rows.map((r) => ({
    id: str(r.ARTICLE_ID),
    title: str(r.TITLE),
    productId: str(r.PRODUCT_ID),
    productName: str(r.PRODUCT_NAME),
    type: str(r.ARTICLE_TYPE),
    updatedOn: str(r.UPDATED_ON),
    chars: num(r.CHARS),
  }));
}

export async function getArticle(id: string): Promise<ArticleDetail | null> {
  const rows = await q(SQL.article(db()), [id]);
  const r = rows[0];
  if (!r) return null;
  return {
    id: str(r.ARTICLE_ID),
    title: str(r.TITLE),
    productId: str(r.PRODUCT_ID),
    productName: str(r.PRODUCT_NAME),
    type: str(r.ARTICLE_TYPE),
    updatedOn: str(r.UPDATED_ON),
    chars: num(r.CHARS),
    body: str(r.BODY),
    bestMatchTickets: num(r.BEST_MATCH),
    notCoveredTickets: num(r.NOT_COVERED),
  };
}

// ---------------------------------------------------------------------------
// answer draft (AI_COMPLETE, grounded in the Cortex Search hits)
// ---------------------------------------------------------------------------
export async function draftAnswer(id: string): Promise<AnswerDraft | null> {
  const detail = await getTicket(id);
  if (!detail) return null;
  const t = detail.ticket;
  const hits = await search(ticketQuery(t), t.productId, 4);
  const articles = hits.length ? await q(SQL.articlesByIds(db(), hits.length), hits.map((h) => h.id)) : [];
  const byId = new Map(articles.map((a) => [str(a.ARTICLE_ID), a]));
  const knowledge = hits
    .map((h) => byId.get(h.id))
    .filter((a): a is Row => Boolean(a))
    .map((a) => `[${str(a.ARTICLE_ID)}] ${str(a.TITLE)}（最終更新 ${str(a.UPDATED_ON)}）\n${str(a.BODY)}`)
    .join('\n\n');
  const thread = detail.thread
    .map((m) => `${m.sender === 'customer' ? 'お客様' : '相談室'}（${m.sentAt}）:\n${m.body}`)
    .join('\n\n');
  const orders = detail.customer.orders
    .map((o) => `- ${o.productName}：${o.purchasedAt} 購入（${o.channel}）${o.warrantyUntil ? `、保証 ${o.warrantyUntil} まで${o.extended ? '（延長保証）' : ''}` : ''}${o.cycle ? `、定期便 ${o.cycle}ごと` : ''}`)
    .join('\n');
  const history = detail.customer.tickets
    .slice(0, 5)
    .map((p) => `- ${p.createdAt.slice(0, 10)} ${p.subject}（${p.category}・${p.status}）`)
    .join('\n');
  const surname = VIEWER.name.split(' ')[0];
  const prompt = [
    `あなたは「そらまど家電 お客様相談室」のオペレーター（${surname}）です。次の問い合わせへの返信の下書きを書いてください。`,
    '決まり:',
    `- です・ます調。最初に宛名「${detail.customer.name.split(' ')[0]} 様」、最後に署名「そらまど家電 お客様相談室 ${surname}」。`,
    '- 手順や案内は、下の「ナレッジ」に書かれていることだけを使う。使った記事は本文中に（KB-000）の形で番号を示す。',
    '- ナレッジに書かれていないこと（原因、修理の可否、日程、返金など）は約束しない。確かめる必要があることは missing_info に短く挙げる。',
    '- 安全にかかわる可能性があるときは、最初に使用の中止をお願いする。',
    '- 同じ内容で何度も問い合わせているお客様には、まずお詫びをする。',
    '- 本文は 250〜550 字。tone は返信の方針を 15 字以内で（例「お詫びを先に」「手順の案内」）。',
    '',
    `件名: ${t.subject}`,
    `製品: ${t.productName}`,
    `AI の要約: ${t.summary}（症状: ${t.symptom}／いつから: ${t.since}／求めていること: ${t.request}）`,
    `安全にかかわる可能性: ${t.safety ? 'あり' : 'なし'}`,
    '',
    'やりとり（個人情報は伏せてあります）:',
    thread,
    '',
    'お客様の購入・登録:',
    orders || '- 登録なし',
    'このお客様のほかの問い合わせ:',
    history || '- なし',
    '',
    'ナレッジ（Cortex Search の上位）:',
    knowledge || '（該当する記事はありません）',
  ].join('\n');
  const rows = await q(SQL.draft(), [prompt]);
  const out = json(rows[0]?.R) as Row | null;
  if (!out || typeof out.draft !== 'string') throw new Error('AI_COMPLETE returned no draft');
  // Citations must point at what the model was given: the hits, or articles those hits refer to.
  const valid = new Set([...hits.map((h) => h.id), ...(knowledge.match(/KB-\d{3}/g) ?? [])]);
  const cited = [...(Array.isArray(out.cited_article_ids) ? out.cited_article_ids : []).map(String), ...(out.draft.match(/KB-\d{3}/g) ?? [])];
  return {
    draft: out.draft,
    citedArticleIds: [...new Set(cited)].filter((x) => valid.has(x)),
    missingInfo: (Array.isArray(out.missing_info) ? out.missing_info : []).map(String),
    tone: str(out.tone),
    model: DRAFT_MODEL,
  };
}

// ---------------------------------------------------------------------------
// writes: reply / assign / escalate / hold / resolve
// ---------------------------------------------------------------------------
export type ActionInput = { action: 'REPLY' | 'ASSIGN' | 'ESCALATE' | 'HOLD' | 'RESOLVE'; body?: string; assigneeId?: string };

export async function actOnTicket(id: string, input: ActionInput): Promise<ActionResult | null> {
  const detail = await getTicket(id);
  if (!detail) return null;
  const t = detail.ticket;
  const agentIds = new Set(detail.agents.map((a) => a.id));
  let newStatus: Status | null = null;
  let assignee: string | null = null;
  switch (input.action) {
    case 'REPLY':
      newStatus = '対応中';
      if (!t.assigneeId) assignee = VIEWER.id;
      break;
    case 'ASSIGN':
      assignee = input.assigneeId && agentIds.has(input.assigneeId) ? input.assigneeId : VIEWER.id;
      if (t.status === '新規') newStatus = '対応中';
      break;
    case 'ESCALATE':
      assignee = 'A07'; // 製品担当
      if (t.status === '新規') newStatus = '対応中';
      break;
    case 'HOLD':
      newStatus = '保留';
      break;
    case 'RESOLVE':
      newStatus = '解決';
      break;
  }
  await q(SQL.insertAction(db()), [id, input.action, input.body ?? null, newStatus, assignee]);
  const after = await getTicket(id);
  return { ok: true, status: after?.ticket.status ?? newStatus ?? t.status, assigneeName: after?.ticket.assigneeName ?? null, escalated: after?.ticket.escalated ?? false };
}

// ---------------------------------------------------------------------------
// お客様の声
// ---------------------------------------------------------------------------
export const VOC_WEEKS = 12;

export async function getVoc(): Promise<VocData> {
  const d = db();
  const [as, products, volume, sentimentRows, emerging] = await Promise.all([
    asOf(),
    q(SQL.products(d)),
    q(SQL.vocVolume(d)),
    q(SQL.vocSentiment(d)),
    q(SQL.vocEmerging(d)),
  ]);
  const weeks = Array.from({ length: VOC_WEEKS }, (_, i) => ({ index: i, label: weekLabel(as, i) }));
  // Emerging-issue score: this week's count against the mean and standard deviation of the 8 weeks before.
  const series = new Map<string, { productId: string; productName: string; category: string; w: number[] }>();
  for (const r of emerging) {
    const key = `${str(r.PRODUCT_ID)}|${str(r.CATEGORY)}`;
    if (!series.has(key)) series.set(key, { productId: str(r.PRODUCT_ID), productName: str(r.PRODUCT_NAME), category: str(r.CATEGORY), w: Array(9).fill(0) });
    const wk = num(r.WEEK);
    if (wk >= 0 && wk < 9) series.get(key)!.w[wk] = num(r.N);
  }
  const em = [...series.values()]
    .map((s) => {
      const base = s.w.slice(1, 9);
      const mean = base.reduce((a, b) => a + b, 0) / base.length;
      const sd = Math.sqrt(base.reduce((a, b) => a + (b - mean) ** 2, 0) / base.length);
      const score = (s.w[0] - mean) / Math.max(sd, 1);
      return { productId: s.productId, productName: s.productName, category: s.category, thisWeek: s.w[0], baseline: Math.round(mean * 10) / 10, sd: Math.round(sd * 10) / 10, score: Math.round(score * 10) / 10, weekly: [...s.w].reverse() };
    })
    .filter((s) => s.thisWeek >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  return {
    asOf: as,
    weeks,
    products: products.map((p) => ({ id: str(p.PRODUCT_ID), name: str(p.PRODUCT_NAME) })),
    volume: volume.map((r) => ({ week: num(r.WEEK), category: str(r.CATEGORY), n: num(r.N) })).filter((r) => r.week < VOC_WEEKS),
    sentiment: sentimentRows
      .map((r) => ({ week: num(r.WEEK), positive: num(r.POSITIVE), negative: num(r.NEGATIVE), neutral: num(r.NEUTRAL), mixed: num(r.MIXED) }))
      .filter((r) => r.week < VOC_WEEKS)
      .sort((a, b) => a.week - b.week),
    emerging: em,
  };
}

export async function getVocQuotes(week: number, productId: string): Promise<VocQuotes> {
  const rows = await q(SQL.vocQuotes(db()), [productId, week]);
  // Keep a few quotes per category so one topic does not fill the list.
  const per = new Map<string, number>();
  const quotes = [];
  for (const r of rows) {
    const cat = str(r.CATEGORY);
    if ((per.get(cat) ?? 0) >= 2 || quotes.length >= 5) continue;
    per.set(cat, (per.get(cat) ?? 0) + 1);
    quotes.push({ ticketId: str(r.TICKET_ID), text: str(r.TEXT).replace(/\s+/g, ' '), sentiment: sentiment(r.SENTIMENT), category: cat });
  }
  return { week, productId, ticketCount: rows.length ? num(rows[0].TICKET_COUNT) : 0, quotes };
}

export async function getVocSummary(week: number, productId: string): Promise<VocSummary> {
  const d = db();
  const cached = await q(SQL.vocSummaryCached(d), [week, productId]);
  if (cached[0]) return { week, productId, ticketCount: num(cached[0].TICKET_COUNT), summary: str(cached[0].SUMMARY) };
  const rows = await q(SQL.vocSummary(d), [productId, week]);
  const count = num(rows[0]?.TICKET_COUNT);
  if (count === 0) return { week, productId, ticketCount: 0, summary: '' };
  const summary = str(rows[0]?.SUMMARY).trim();
  await q(SQL.vocSummarySave(d), [week, productId, summary, count]);
  return { week, productId, ticketCount: count, summary };
}

// ---------------------------------------------------------------------------
// ナレッジのすき間
// ---------------------------------------------------------------------------
export async function getGaps(): Promise<GapsData> {
  const d = db();
  const [as, topics, examples, stats, drafts, reviewRows] = await Promise.all([
    asOf(),
    q(SQL.gapTopics(d)),
    q(SQL.gapExamples(d)),
    q(SQL.gapStats(d)),
    q(SQL.gapDrafts(d)),
    q(SQL.articleReviews(d)),
  ]);
  const evidenceIds = [...new Set(reviewRows.flatMap((r) => ((json(r.EVIDENCE) as unknown[]) ?? []).map(String)))].slice(0, 60);
  const subjects = evidenceIds.length ? await q(SQL.ticketSubjects(d, evidenceIds.length), evidenceIds) : [];
  const subj = new Map(subjects.map((r) => [str(r.TICKET_ID), { subject: str(r.SUBJECT), summary: str(r.SUMMARY) }]));
  const reviews = reviewRows.map((r) => ({
    articleId: str(r.ARTICLE_ID),
    title: str(r.TITLE),
    productName: str(r.PRODUCT_NAME),
    updatedOn: str(r.UPDATED_ON),
    recentTickets: num(r.RECENT_TICKETS),
    reason: str(r.REASON),
    evidence: ((json(r.EVIDENCE) as unknown[]) ?? [])
      .map(String)
      .filter((id) => subj.has(id))
      .slice(0, 3)
      .map((id) => ({ ticketId: id, ...subj.get(id)! })),
  }));
  const ex = new Map<string, GapTopic['examples']>();
  for (const r of examples) {
    const id = str(r.TOPIC_ID);
    if (!ex.has(id)) ex.set(id, []);
    ex.get(id)!.push({ ticketId: str(r.TICKET_ID), subject: str(r.SUBJECT), summary: str(r.SUMMARY), createdAt: str(r.CREATED_AT), status: status(r.STATUS) });
  }
  const s = stats[0] ?? {};
  return {
    asOf: as,
    judged: num(s.JUDGED),
    covered: num(s.COVERED),
    candidates: num(s.NOT_COVERED),
    topics: topics.map((r) => {
      const sim = num(r.AVG_SIMILARITY);
      const nearest = opt(r.NEAREST_ARTICLE_ID);
      return {
        id: str(r.TOPIC_ID),
        productId: str(r.PRODUCT_ID),
        productName: str(r.PRODUCT_NAME),
        title: str(r.TITLE),
        description: str(r.DESCRIPTION),
        ticketCount: num(r.TICKET_COUNT),
        last14d: num(r.LAST_14D),
        firstSeen: str(r.FIRST_SEEN),
        lastSeen: str(r.LAST_SEEN),
        nearestArticle: nearest ? { id: nearest, title: str(r.NEAREST_TITLE), updatedOn: str(r.NEAREST_UPDATED) } : null,
        avgSimilarity: Math.round(sim * 1000) / 1000,
        // An article that is already close but does not answer: suggest updating it.
        suggestion: nearest && sim >= GAP_UPDATE_SIMILARITY ? '記事の更新' : '新しい記事',
        examples: ex.get(str(r.TOPIC_ID)) ?? [],
      };
    }),
    drafts: drafts.map((r) => ({ draftId: str(r.DRAFT_ID), topicId: str(r.TOPIC_ID), title: str(r.TITLE), savedAt: str(r.SAVED_AT) })),
    reviews,
  };
}

// Mean cosine similarity (voyage-multilingual-2) above which the nearest article is "about the same thing".
export const GAP_UPDATE_SIMILARITY = 0.7;

export async function draftFaq(topicId: string): Promise<FaqDraft | null> {
  const rows = await q(SQL.gapTopic(db()), [topicId]);
  const g = rows[0];
  if (!g) return null;
  const nearest = opt(g.NEAREST_ARTICLE_ID);
  const update = nearest && num(g.AVG_SIMILARITY) >= GAP_UPDATE_SIMILARITY;
  const prompt = [
    'あなたは「そらまど家電」のお客様相談室で、ヘルプ記事（FAQ）を書く担当者です。',
    `製品: ${str(g.PRODUCT_NAME)}`,
    `話題: ${str(g.TITLE)}（${str(g.DESCRIPTION)}）`,
    update
      ? `既存の記事 ${nearest}「${str(g.NEAREST_TITLE)}」は、この話題に近いものの答えきれていません。お客様の声と食い違う点を直した改訂版を書いてください。\n既存の記事:\n${str(g.NEAREST_BODY)}`
      : '今のヘルプ記事にはこの話題を扱うものがありません。新しい記事の下書きを書いてください。',
    '',
    '決まり: です・ます調。お客様の声から読み取れる症状と、お客様が自分で試せる手順だけを書く。原因や修正の時期など、わからないことは断定しない（「確認中です」と書く）。',
    'title は 30 字以内、summary は 80 字以内、steps は 3〜6 個（1 つ 60 字以内）、when_to_contact は 80 字以内。',
    '',
    '問い合わせの要約（新しい順）:',
    str(g.SUMMARIES).split('\n').slice(0, 25).join('\n'),
  ].join('\n');
  const out = json((await q(SQL.faqDraft(), [prompt]))[0]?.R) as Row | null;
  if (!out || typeof out.title !== 'string') throw new Error('AI_COMPLETE returned no FAQ draft');
  const steps = (Array.isArray(out.steps) ? out.steps : []).map(String);
  const body = [str(out.summary), '', ...steps.map((s, i) => `${i + 1}. ${s}`), '', str(out.when_to_contact)].join('\n');
  return { title: out.title, summary: str(out.summary), steps, whenToContact: str(out.when_to_contact), body, basedOn: update ? nearest : null };
}

export async function saveFaq(topicId: string, title: string, body: string, basedOn: string | null) {
  const d = db();
  await q(SQL.saveDraft(d), [topicId, title, body, basedOn]);
  const rows = await q(SQL.lastDraft(d), [topicId]);
  return { ok: true as const, draftId: str(rows[0]?.DRAFT_ID), savedAt: str(rows[0]?.SAVED_AT) };
}

// ---------------------------------------------------------------------------
// 運用
// ---------------------------------------------------------------------------
const round1 = (v: unknown) => Math.round(num(v) * 10) / 10;

export async function getOps(): Promise<OpsData> {
  const d = db();
  const [as, weekly, backlog, kpis, channel, category, breaches, inbox] = await Promise.all([
    asOf(),
    q(SQL.opsWeekly(d)),
    q(SQL.opsBacklog(d)),
    q(SQL.opsKpis(d)),
    q(SQL.opsByChannel(d)),
    q(SQL.opsByCategory(d)),
    q(SQL.opsBreaches(d)),
    q(SQL.inbox(d)),
  ]);
  const open = inbox.map(ticketRow).filter((t) => t.status !== '保留');
  const k = kpis[0] ?? {};
  const bl = new Map(backlog.map((r) => [num(r.WEEK), num(r.BACKLOG)]));
  return {
    asOf: as,
    kpis: {
      openNow: open.length,
      overdueNow: open.filter((t) => t.slaState === '超過').length,
      medianFirstResponseH: round1(k.MEDIAN_FRT_H),
      slaBreachRate: Math.round(num(k.BREACH_RATE) * 1000) / 1000,
      medianResolutionH: round1(k.MEDIAN_RES_H),
      csat: Math.round(num(k.CSAT) * 100) / 100,
      csatResponses: num(k.CSAT_N),
    },
    weekly: weekly
      .map((r) => ({
        week: num(r.WEEK),
        label: weekLabel(as, num(r.WEEK)),
        tickets: num(r.TICKETS),
        medianFrtH: round1(r.MEDIAN_FRT_H),
        breaches: num(r.BREACHES),
        csat: optNum(r.CSAT) === null ? null : Math.round(num(r.CSAT) * 100) / 100,
        backlog: bl.get(num(r.WEEK)) ?? 0,
      }))
      .filter((r) => r.week < 12)
      .sort((a, b) => b.week - a.week),
    byChannel: channel.map((r) => ({ channel: str(r.CHANNEL), tickets: num(r.TICKETS), medianFrtH: round1(r.MEDIAN_FRT_H), csat: optNum(r.CSAT) === null ? null : Math.round(num(r.CSAT) * 100) / 100, breaches: num(r.BREACHES) })),
    byCategory: category.map((r) => ({ category: str(r.CATEGORY), tickets: num(r.TICKETS), medianResolutionH: round1(r.MEDIAN_RES_H), csat: optNum(r.CSAT) === null ? null : Math.round(num(r.CSAT) * 100) / 100 })),
    breaches: breaches.map((r) => ({ id: str(r.TICKET_ID), subject: str(r.SUBJECT), channel: str(r.CHANNEL), createdAt: str(r.CREATED_AT), slaHours: num(r.SLA_HOURS), firstResponseAt: opt(r.FIRST_RESPONSE_AT), hoursLate: round1(r.HOURS_LATE), status: status(r.STATUS) })),
  };
}

// ---------------------------------------------------------------------------
// クレームの芽
// ---------------------------------------------------------------------------
export async function getWatch(): Promise<WatchData> {
  const [as, rows] = await Promise.all([asOf(), q(SQL.watch(db()))]);
  const by = new Map<string, WatchData['customers'][number]>();
  for (const r of rows) {
    const id = str(r.CUSTOMER_ID);
    if (!by.has(id)) by.set(id, { customerId: id, name: str(r.CUSTOMER_NAME), contacts: num(r.CONTACTS), negative: 0, firstAt: str(r.CREATED_AT), lastAt: str(r.CREATED_AT), products: [], openTickets: 0, tickets: [] });
    const c = by.get(id)!;
    const s = sentiment(r.SENTIMENT);
    const emotion = str(r.EMOTION);
    if (s === 'negative' || s === 'mixed' || emotion === '怒り' || emotion === '不満') c.negative += 1;
    c.lastAt = str(r.CREATED_AT);
    if (!c.products.includes(str(r.PRODUCT_NAME))) c.products.push(str(r.PRODUCT_NAME));
    const st = status(r.STATUS);
    if (st !== '解決') c.openTickets += 1;
    c.tickets.push({ id: str(r.TICKET_ID), subject: str(r.SUBJECT), createdAt: str(r.CREATED_AT), status: st, sentiment: s, emotion, summary: str(r.SUMMARY) });
  }
  const customers = [...by.values()]
    .filter((c) => c.negative >= 2)
    .sort((a, b) => b.openTickets - a.openTickets || b.contacts - a.contacts || b.lastAt.localeCompare(a.lastAt));
  return { asOf: as, customers };
}
