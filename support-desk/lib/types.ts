/** Shapes of the JSON the API routes return (Live) and lib/sample/api.ts returns (sample). */

export type Status = '新規' | '対応中' | '保留' | '解決';
export const OPEN_STATUSES: Status[] = ['新規', '対応中', '保留'];
export const CATEGORIES = ['使い方', '不具合・故障', '修理・保証', '配送・返品', '定期便・契約', '安全', 'ご意見・ご要望', 'お礼'] as const;
export type Sentiment = 'positive' | 'negative' | 'neutral' | 'mixed' | 'unknown';
export type SlaState = '超過' | '残りわずか' | '期限内' | '応答済み';

export interface Product {
  id: string;
  name: string;
}

export interface TicketRow {
  id: string;
  subject: string;
  productId: string;
  productName: string;
  channel: string;
  createdAt: string; // 'YYYY-MM-DD HH:MM:SS' (JST)
  status: Status;
  assigneeId: string | null;
  assigneeName: string | null;
  customerId: string;
  customerName: string;
  category: string;
  sentiment: Sentiment;
  emotion: string;
  safety: boolean;
  escalated: boolean;
  summary: string;
  slaHours: number;
  slaDueAt: string;
  firstResponseAt: string | null;
  minutesLeft: number; // until the first-response SLA (negative = overdue)
  slaState: SlaState;
  recentContacts: number; // the customer's inquiries in the last 7 days
  priority: 1 | 2 | 3 | 4;
  priorityReason: string;
}

export interface InboxData {
  asOf: string;
  viewer: { id: string; name: string };
  counts: Record<Status, number>;
  tickets: TicketRow[];
}

export interface ThreadMessage {
  id: string;
  sender: 'customer' | 'agent';
  sentAt: string;
  body: string;
  fromApp: boolean;
}

export interface TicketDetail {
  asOf: string;
  ticket: TicketRow & {
    topic: string;
    modelText: string;
    symptom: string;
    since: string;
    request: string;
    csat: number | null;
    resolvedAt: string | null;
    orderId: string | null;
  };
  thread: ThreadMessage[];
  customer: {
    id: string;
    name: string;
    email: string;
    since: string;
    orders: { id: string; productName: string; purchasedAt: string; channel: string; warrantyUntil: string | null; extended: boolean; cycle: string | null }[];
    tickets: { id: string; subject: string; createdAt: string; status: Status; category: string }[];
  };
  agents: { id: string; name: string; team: string }[];
}

export interface KnowledgeHit {
  id: string;
  title: string;
  productId: string;
  type: string;
  updatedOn: string;
  snippet: string;
  score: number | null; // Cortex Search relevance (cosine similarity), when returned
}

export interface KnowledgeHits {
  query: string;
  hits: KnowledgeHit[];
}

export interface AnswerDraft {
  draft: string;
  citedArticleIds: string[];
  missingInfo: string[];
  tone: string;
  model: string;
}

export interface ArticleSummary {
  id: string;
  title: string;
  productId: string;
  productName: string;
  type: string;
  updatedOn: string;
  chars: number;
}

export interface ArticleDetail extends ArticleSummary {
  body: string;
  bestMatchTickets: number; // tickets whose closest article (AI_EMBED) is this one, last 90 days
  notCoveredTickets: number; // ...of which AI_FILTER judged not answered
}

export interface VocWeek {
  index: number; // 0 = the 7 days up to the as-of time
  label: string; // '12/4〜12/10'
}

export interface VocData {
  asOf: string;
  weeks: VocWeek[];
  products: Product[];
  volume: { week: number; category: string; n: number }[];
  sentiment: { week: number; positive: number; negative: number; neutral: number; mixed: number }[];
  emerging: {
    productId: string;
    productName: string;
    category: string;
    thisWeek: number;
    baseline: number; // mean of the 8 weeks before
    sd: number;
    score: number; // (thisWeek - baseline) / max(sd, 1)
    weekly: number[]; // oldest .. newest, 9 weeks
  }[];
}

export interface VocQuotes {
  week: number;
  productId: string;
  ticketCount: number;
  quotes: { ticketId: string; text: string; sentiment: Sentiment; category: string }[];
}

export interface VocSummary {
  week: number;
  productId: string;
  ticketCount: number;
  summary: string;
}

export interface GapTopic {
  id: string;
  productId: string;
  productName: string;
  title: string;
  description: string;
  ticketCount: number;
  last14d: number;
  firstSeen: string;
  lastSeen: string;
  nearestArticle: { id: string; title: string; updatedOn: string } | null;
  avgSimilarity: number;
  suggestion: '記事の更新' | '新しい記事';
  examples: { ticketId: string; subject: string; summary: string; createdAt: string; status: Status }[];
}

export interface GapsData {
  asOf: string;
  candidates: number;
  covered: number;
  judged: number;
  topics: GapTopic[];
  reviews: {
    articleId: string;
    title: string;
    productName: string;
    updatedOn: string;
    recentTickets: number;
    reason: string;
    evidence: { ticketId: string; subject: string; summary: string }[];
  }[];
  drafts: { draftId: string; topicId: string; title: string; savedAt: string }[];
}

export interface FaqDraft {
  title: string;
  summary: string;
  steps: string[];
  whenToContact: string;
  body: string;
  basedOn: string | null;
}

export interface OpsData {
  asOf: string;
  kpis: {
    openNow: number;
    overdueNow: number;
    medianFirstResponseH: number; // last 30 days
    slaBreachRate: number; // last 30 days, 0..1
    medianResolutionH: number;
    csat: number; // last 30 days
    csatResponses: number;
  };
  weekly: { week: number; label: string; tickets: number; medianFrtH: number; breaches: number; csat: number | null; backlog: number }[];
  byChannel: { channel: string; tickets: number; medianFrtH: number; csat: number | null; breaches: number }[];
  byCategory: { category: string; tickets: number; medianResolutionH: number; csat: number | null }[];
  breaches: { id: string; subject: string; channel: string; createdAt: string; slaHours: number; firstResponseAt: string | null; hoursLate: number; status: Status }[];
}

export interface WatchData {
  asOf: string;
  customers: {
    customerId: string;
    name: string;
    contacts: number; // max inquiries within 7 days
    negative: number;
    firstAt: string;
    lastAt: string;
    products: string[];
    openTickets: number;
    tickets: { id: string; subject: string; createdAt: string; status: Status; sentiment: Sentiment; emotion: string; summary: string }[];
  }[];
}

export interface ActionResult {
  ok: true;
  status: Status;
  assigneeName: string | null;
  escalated: boolean;
}
