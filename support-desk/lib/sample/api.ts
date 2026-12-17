/**
 * The sample build's answers to /api/* (installed by lib/sample/install.ts). Everything comes from
 * snapshot.json, which scripts/record-snapshot.mjs recorded from the Live app. Writes (reply, assign,
 * escalate, hold, resolve, save a FAQ draft) live in this browser tab only: a reload resets them.
 * Every AI-written text gets the 【サンプル】 prefix here; the Live app never stores it.
 */
import type {
  AnswerDraft,
  ArticleDetail,
  ArticleSummary,
  FaqDraft,
  GapsData,
  InboxData,
  KnowledgeHits,
  OpsData,
  Status,
  TicketDetail,
  TicketRow,
  VocData,
  VocQuotes,
  VocSummary,
  WatchData,
} from '@/lib/types';

import raw from './snapshot.json';

type Snapshot = {
  recordedAt: string;
  inbox: InboxData;
  voc: VocData;
  gaps: GapsData;
  ops: OpsData;
  watch: WatchData;
  articleList: { articles: ArticleSummary[] };
  tickets: Record<string, TicketDetail>;
  ticketKnowledge: Record<string, KnowledgeHits>;
  drafts: Record<string, AnswerDraft>;
  articleDetails: Record<string, ArticleDetail>;
  searches: Record<string, KnowledgeHits>;
  vocQuotes: Record<string, VocQuotes>;
  vocSummaries: Record<string, VocSummary>;
  faqDrafts: Record<string, FaqDraft>;
};
const snap = raw as unknown as Snapshot;

type Res = { json: unknown; status?: number };
const ok = (json: unknown): Res => ({ json });
const notFound = (error = 'サンプル版には、このデータがありません。'): Res => ({ json: { error }, status: 404 });
const bad = (error: string): Res => ({ json: { error }, status: 400 });

export const SAMPLE_ONLY_PRESETS = 'サンプル版では、用意した質問（選択肢）にだけ答えます。';
const MARK = '【サンプル】';
const mark = (s: string) => (s && !s.startsWith(MARK) ? MARK + s : s);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ---------------------------------------------------------------------------
// in-tab state for the writes
// ---------------------------------------------------------------------------
type Change = { status?: Status; assigneeId?: string; escalated?: boolean; replies: { body: string; sentAt: string }[] };
const changes = new Map<string, Change>();
const savedDrafts: GapsData['drafts'] = [];

const VIEWER_ID = snap.inbox.viewer.id;
const ESCALATION_AGENT = 'A07'; // 製品担当 (same as lib/desk.ts)

function nowText(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function agentName(id: string | null | undefined): string | null {
  if (!id) return null;
  const any = Object.values(snap.tickets)[0];
  return any?.agents.find((a) => a.id === id)?.name ?? null;
}

/** Same rules as ticketRow() in lib/desk.ts, after the in-tab changes. */
function applyChange<T extends TicketRow>(t: T): T {
  const c = changes.get(t.id);
  if (!c) return { ...t, summary: mark(t.summary) };
  const status = c.status ?? t.status;
  const assigneeId = c.assigneeId ?? t.assigneeId;
  const firstResponseAt = t.firstResponseAt ?? c.replies[0]?.sentAt ?? null;
  const slaState: TicketRow['slaState'] = firstResponseAt ? '応答済み' : t.minutesLeft < 0 ? '超過' : t.minutesLeft <= 240 ? '残りわずか' : '期限内';
  let priority: TicketRow['priority'] = 4;
  let priorityReason = '';
  if (t.safety && status !== '解決') {
    priority = 1;
    priorityReason = '安全にかかわる可能性';
  } else if (slaState === '超過' && status !== '解決') {
    priority = 2;
    priorityReason = '初回応答の期限を超過';
  } else if (status !== '解決' && (slaState === '残りわずか' || t.emotion === '怒り' || (t.recentContacts >= 3 && t.sentiment === 'negative'))) {
    priority = 3;
    priorityReason = slaState === '残りわずか' ? '初回応答の期限が近い' : t.emotion === '怒り' ? 'お客様が強く不満' : '7 日で 3 回以上の問い合わせ';
  }
  return {
    ...t,
    summary: mark(t.summary),
    status,
    assigneeId,
    assigneeName: assigneeId === t.assigneeId ? t.assigneeName : agentName(assigneeId),
    escalated: t.escalated || Boolean(c.escalated),
    firstResponseAt,
    slaState,
    priority,
    priorityReason,
  };
}

const STATUS_ORDER: Record<Status, number> = { 新規: 0, 対応中: 1, 保留: 2, 解決: 3 };
function sortQueue(rows: TicketRow[]): TicketRow[] {
  return [...rows].sort(
    (a, b) =>
      a.priority - b.priority ||
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.firstResponseAt ? 1 : 0) - (b.firstResponseAt ? 1 : 0) ||
      a.minutesLeft - b.minutesLeft ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

function statusOf(id: string, recorded: Status): Status {
  return changes.get(id)?.status ?? recorded;
}

// ---------------------------------------------------------------------------
// screens
// ---------------------------------------------------------------------------
function inbox(): InboxData {
  const counts = { ...snap.inbox.counts };
  for (const t of snap.inbox.tickets) {
    const now = statusOf(t.id, t.status);
    if (now !== t.status) {
      counts[t.status] -= 1;
      counts[now] += 1;
    }
  }
  // Like the Live inbox view: resolved tickets leave the queue.
  const tickets = sortQueue(snap.inbox.tickets.map((t) => applyChange(t)).filter((t) => t.status !== '解決'));
  return { ...snap.inbox, counts, tickets };
}

function ticket(id: string): Res {
  const d = snap.tickets[id];
  if (!d) return notFound('この問い合わせは見つかりませんでした。');
  const out = clone(d);
  out.ticket = applyChange(out.ticket);
  const c = changes.get(id);
  if (c) {
    c.replies.forEach((r, i) => out.thread.push({ id: `sample-${id}-${i}`, sender: 'agent', sentAt: r.sentAt, body: r.body, fromApp: true }));
  }
  return ok(out);
}

function act(id: string, body: Record<string, unknown>): Res {
  const d = snap.tickets[id];
  if (!d) return notFound('この問い合わせは見つかりませんでした。');
  const action = String(body.action ?? '');
  const c = changes.get(id) ?? { replies: [] };
  const current = applyChange(d.ticket);
  switch (action) {
    case 'REPLY': {
      const text = typeof body.body === 'string' ? body.body.trim() : '';
      if (!text) return bad('返信の本文を入力してください。');
      c.replies.push({ body: text.slice(0, 4000), sentAt: nowText() });
      c.status = '対応中';
      if (!current.assigneeId) c.assigneeId = VIEWER_ID;
      break;
    }
    case 'ASSIGN': {
      const want = typeof body.assigneeId === 'string' ? body.assigneeId : VIEWER_ID;
      c.assigneeId = d.agents.some((a) => a.id === want) ? want : VIEWER_ID;
      if (current.status === '新規') c.status = '対応中';
      break;
    }
    case 'ESCALATE':
      c.assigneeId = ESCALATION_AGENT;
      c.escalated = true;
      if (current.status === '新規') c.status = '対応中';
      break;
    case 'HOLD':
      c.status = '保留';
      break;
    case 'RESOLVE':
      c.status = '解決';
      break;
    default:
      return bad('操作の種類が正しくありません。');
  }
  changes.set(id, c);
  const after = applyChange(d.ticket);
  return ok({ ok: true, status: after.status, assigneeName: after.assigneeName, escalated: after.escalated });
}

function draft(id: string): Res {
  const d = snap.drafts[id];
  if (!d) return notFound('サンプル版には、この問い合わせの回答案がありません。');
  return ok({ ...d, draft: mark(d.draft) });
}

function knowledge(params: URLSearchParams): Res {
  const q = (params.get('q') ?? '').trim();
  if (!q) return ok(snap.articleList);
  const hit = snap.searches[q];
  return hit ? ok(hit) : notFound(SAMPLE_ONLY_PRESETS);
}

function gaps(): GapsData {
  const g = clone(snap.gaps);
  for (const t of g.topics) {
    t.description = mark(t.description);
    t.examples = t.examples.map((e) => ({ ...e, summary: mark(e.summary), status: statusOf(e.ticketId, e.status) }));
  }
  for (const r of g.reviews) {
    r.reason = mark(r.reason);
    r.evidence = r.evidence.map((e) => ({ ...e, summary: mark(e.summary) }));
  }
  g.drafts = [...savedDrafts, ...g.drafts];
  return g;
}

function faqDraft(id: string): Res {
  const d = snap.faqDrafts[id];
  if (!d) return notFound('サンプル版には、この話題の下書きがありません。');
  return ok({ ...d, title: mark(d.title), summary: mark(d.summary), body: mark(d.body) });
}

function saveFaq(id: string, body: Record<string, unknown>): Res {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!title || !text) return bad('見出しと本文を入力してください。');
  const saved = { draftId: `sample-${savedDrafts.length + 1}`, topicId: id, title: title.slice(0, 120), savedAt: nowText() };
  savedDrafts.unshift(saved);
  return ok({ ok: true, draftId: saved.draftId, savedAt: saved.savedAt });
}

function watch(): WatchData {
  const w = clone(snap.watch);
  for (const c of w.customers) {
    c.tickets = c.tickets.map((t) => ({ ...t, summary: mark(t.summary), status: statusOf(t.id, t.status) }));
    c.openTickets = c.tickets.filter((t) => t.status !== '解決').length;
  }
  return w;
}

function vocSummary(body: Record<string, unknown>): Res {
  const s = snap.vocSummaries[`${Number(body.week)}|${String(body.product)}`];
  if (!s) return notFound('サンプル版には、この週の要約がありません。');
  return ok({ ...s, summary: s.summary ? mark(s.summary) : s.summary });
}

// ---------------------------------------------------------------------------
// router
// ---------------------------------------------------------------------------
export function handleApi(method: string, path: string, params: URLSearchParams, body: unknown): Res {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const p = path.replace(/\/+$/, '');
  let m: RegExpExecArray | null;
  if (method === 'GET') {
    if (p === '/api/inbox') return ok(inbox());
    if ((m = /^\/api\/tickets\/([^/]+)$/.exec(p))) return ticket(m[1]);
    if ((m = /^\/api\/tickets\/([^/]+)\/knowledge$/.exec(p))) return snap.ticketKnowledge[m[1]] ? ok(snap.ticketKnowledge[m[1]]) : notFound();
    if (p === '/api/knowledge') return knowledge(params);
    if ((m = /^\/api\/knowledge\/([^/]+)$/.exec(p))) return snap.articleDetails[m[1]] ? ok(snap.articleDetails[m[1]]) : notFound('この記事は見つかりませんでした。');
    if (p === '/api/voc') return ok(snap.voc);
    if (p === '/api/voc/quotes') {
      const q = snap.vocQuotes[`${params.get('week')}|${params.get('product')}`];
      return q ? ok(q) : notFound();
    }
    if (p === '/api/gaps') return ok(gaps());
    if (p === '/api/ops') return ok(snap.ops);
    if (p === '/api/watch') return ok(watch());
  }
  if (method === 'POST') {
    if ((m = /^\/api\/tickets\/([^/]+)\/draft$/.exec(p))) return draft(m[1]);
    if ((m = /^\/api\/tickets\/([^/]+)\/actions$/.exec(p))) return act(m[1], b);
    if (p === '/api/voc/summary') return vocSummary(b);
    if ((m = /^\/api\/gaps\/([^/]+)\/draft$/.exec(p))) return faqDraft(m[1]);
    if ((m = /^\/api\/gaps\/([^/]+)\/save$/.exec(p))) return saveFaq(m[1], b);
  }
  return notFound('サンプル版では、この操作に答えられません。');
}
